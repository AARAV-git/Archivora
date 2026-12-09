from app.config import get_settings
from tests.api.test_pipeline import CLOUD, upload


def test_repository_crud_and_permissions(client, make_user):
    a, b = make_user(), make_user()
    H = a["headers"]
    tree = client.get("/api/v1/repository/tree", headers=H).json()
    assert any(d["slug"] == "ai-machine-learning" and d["topics"] for d in tree) and tree[-1]["slug"] == "other"

    d = client.post("/api/v1/repository/domains", headers=H, json={"name": "My Reading List"})
    assert d.status_code == 201 and d.json()["is_system"] is False
    assert client.post("/api/v1/repository/domains", headers=H, json={"name": "my reading list"}).status_code == 409
    did = d.json()["id"]
    t = client.post(f"/api/v1/repository/domains/{did}/topics", headers=H, json={"name": "Rust"})
    assert t.status_code == 201
    # private to its owner
    assert client.get(f"/api/v1/repository/domains/{did}/topics", headers=b["headers"]).status_code == 404
    assert did not in [x["id"] for x in client.get("/api/v1/repository/domains", headers=b["headers"]).json()]
    # system domains are read-only for normal users, even for deletes
    sys_id = tree[0]["id"]
    assert client.patch(f"/api/v1/repository/domains/{sys_id}", headers=H, json={"name": "Hacked"}).status_code == 403
    assert client.delete(f"/api/v1/repository/domains/{sys_id}", headers=H).status_code == 403
    assert client.post("/api/v1/repository/domains", headers=H, json={"name": "Shared", "system": True}).status_code == 403

    cid = upload(client, a, CLOUD).json()["content_id"]
    assert client.patch(f"/api/v1/content/{cid}", headers=H, json={"domain_id": did, "topic_id": t.json()["id"]}).status_code == 200
    assert client.get(f"/api/v1/repository/topics/{t.json()['id']}/content", headers=H).json()["total"] == 1
    # deleting a domain keeps the post (uncategorised), never loses data
    assert client.delete(f"/api/v1/repository/domains/{did}", headers=H).status_code == 204
    after = client.get(f"/api/v1/content/{cid}", headers=H).json()
    assert after["domain"] is None and after["title"]


def test_ai_created_topics_are_per_user(client, make_user):
    a, b = make_user(), make_user()
    cid = upload(client, a, "Tips for managing cloud costs on AWS: budgets alerts reserved capacity rightsizing.").json()["content_id"]
    topic = client.get(f"/api/v1/content/{cid}", headers=a["headers"]).json()["topic"]
    assert topic["name"] == "Cloud Cost Optimization"  # existing system topic reused, not duplicated
    names = [t["name"] for d in client.get("/api/v1/repository/tree", headers=b["headers"]).json() for t in d["topics"]]
    assert names.count("Cloud Cost Optimization") == 1


def test_profile_preferences_password_usage(client, make_user):
    u = make_user()
    H = u["headers"]
    r = client.patch("/api/v1/settings/profile", headers=H, json={"display_name": "Sunny", "preferences": {"default_search_mode": "keyword", "items_per_page": 50}})
    assert r.status_code == 200 and r.json()["preferences"]["default_search_mode"] == "keyword"
    assert client.patch("/api/v1/settings/profile", headers=H, json={"preferences": {"evil": 1}}).status_code == 422
    upload(client, u, CLOUD)
    s = client.get("/api/v1/search", params={"q": "cloud"}, headers=H).json()
    assert s["mode"] == "keyword"  # saved preference used as default
    usage = client.get("/api/v1/settings/usage", headers=H).json()
    assert usage["posts"] == 1 and usage["storage_bytes"] > 0 and usage["daily_ingestions_used"] == 1

    assert client.post("/api/v1/settings/password", headers=H, json={"current_password": "wrong-one-123", "new_password": "An0ther-pass-456"}).status_code == 401
    assert client.post("/api/v1/settings/password", headers=H, json={"current_password": u["password"], "new_password": "An0ther-pass-456"}).status_code == 204
    # old refresh token no longer works; new password does
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": u["refresh"]}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": u["email"], "password": "An0ther-pass-456"}).status_code == 200


def test_delete_account_removes_everything(client, make_user, s3):
    from sqlalchemy import text
    from app.db.session import get_engine
    u = make_user()
    upload(client, u, CLOUD)
    assert len(s3.list_objects_v2(Bucket="archivora-test")["Contents"]) == 1
    assert client.request("DELETE", "/api/v1/settings/account", headers=u["headers"], json={"password": "nope-nope-123"}).status_code == 401
    assert client.request("DELETE", "/api/v1/settings/account", headers=u["headers"], json={"password": u["password"]}).status_code == 204
    assert client.get("/api/v1/auth/me", headers=u["headers"]).status_code == 401
    assert "Contents" not in s3.list_objects_v2(Bucket="archivora-test")
    with get_engine().connect() as c:
        for table in ("posts", "embeddings", "analyses", "sources", "processing_jobs", "storage_objects"):
            assert c.execute(text(f"SELECT count(*) FROM {table}")).scalar() == 0, table


def test_rate_limit_and_quota(client, user, monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true"); monkeypatch.setenv("RATE_LIMIT_AUTH", "3/minute")
    get_settings.cache_clear()
    try:
        codes = [client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "bad-pass-1234"}).status_code for _ in range(5)]
        assert codes[:3] == [401] * 3 and codes[3:] == [429, 429]
        r = client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "bad-pass-1234"})
        assert r.headers["Retry-After"] and r.json()["error"]["code"] == "rate_limited"
    finally:
        monkeypatch.undo(); get_settings.cache_clear()
    monkeypatch.setenv("DAILY_INGESTION_LIMIT", "1"); get_settings.cache_clear()
    try:
        assert upload(client, user, CLOUD).status_code == 202
        r = upload(client, user, CLOUD + " different words entirely about budgets")
        assert r.status_code == 429 and r.json()["error"]["code"] == "quota_exceeded"
    finally:
        monkeypatch.undo(); get_settings.cache_clear()


def test_health_ready_errors_and_headers(client):
    assert client.get("/health").json() == {"status": "ok"}
    r = client.get("/ready")
    assert r.status_code == 200 and r.json()["checks"] == {"database": "ok", "redis": "ok", "storage": "ok"}
    nf = client.get("/api/v1/nope")
    assert nf.status_code == 404 and nf.json()["error"]["code"] == "not_found" and nf.headers["X-Request-ID"]
    assert nf.headers["X-Content-Type-Options"] == "nosniff"
    assert client.get("/health", headers={"X-Request-ID": "abc123"}).headers["X-Request-ID"] == "abc123"
