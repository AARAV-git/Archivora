from tests.conftest import png_with_text
from tests.api.test_pipeline import CLOUD, upload

AI = "Large language models are changing how teams build software. Retrieval augmented generation grounds a model in your own documents and embeddings make search by meaning possible."
HEALTH = "Hospitals are adopting digital health tools. Remote patient monitoring reduces readmissions and clinical teams get earlier alerts."


def make(client, user, text):
    r = upload(client, user, text).json()
    return r["content_id"]


def test_search_keyword_semantic_hybrid(client, user):
    cloud, ai, health = (make(client, user, t) for t in (CLOUD, AI, HEALTH))
    H = user["headers"]

    kw = client.get("/api/v1/search", params={"q": "reserved capacity", "mode": "keyword"}, headers=H).json()
    assert [i["content"]["id"] for i in kw["items"]] == [cloud]
    assert "<mark>" in kw["items"][0]["snippet"] and kw["items"][0]["matched_by"] == ["keyword"]

    # meaning-based: the words "cut"/"spend" are not in the post but cloud/costs overlap semantically (fake embeddings are lexical-ish)
    sem = client.get("/api/v1/search", params={"q": "ways to cut cloud costs", "mode": "semantic"}, headers=H).json()
    assert sem["items"][0]["content"]["id"] == cloud and sem["items"][0]["similarity"] > 0.05

    hy = client.get("/api/v1/search", params={"q": "cloud costs"}, headers=H).json()  # default mode = hybrid
    assert hy["mode"] == "hybrid" and hy["items"][0]["content"]["id"] == cloud
    assert set(hy["items"][0]["matched_by"]) == {"keyword", "semantic"}

    # filters
    dom = client.get(f"/api/v1/content/{cloud}", headers=H).json()["domain"]["id"]
    assert client.get("/api/v1/search", params={"q": "cloud", "mode": "keyword", "domain_id": dom}, headers=H).json()["total"] == 1
    other = client.get("/api/v1/content/" + health, headers=H).json()["domain"]["id"]
    assert client.get("/api/v1/search", params={"q": "cloud", "mode": "keyword", "domain_id": other}, headers=H).json()["total"] == 0
    # injection-ish / odd queries do not error
    assert client.get("/api/v1/search", params={"q": "'; DROP TABLE posts;--", "mode": "hybrid"}, headers=H).status_code == 200
    assert client.get("/api/v1/search", params={"q": "a"}, headers=H).status_code == 422


def test_data_isolation_between_users(client, make_user):
    a, b = make_user(), make_user()
    cid = make(client, a, CLOUD)
    assert client.get(f"/api/v1/content/{cid}", headers=b["headers"]).status_code == 404
    assert client.patch(f"/api/v1/content/{cid}", json={"title": "x"}, headers=b["headers"]).status_code == 404
    assert client.delete(f"/api/v1/content/{cid}", headers=b["headers"]).status_code == 404
    assert client.get("/api/v1/content", headers=b["headers"]).json()["total"] == 0
    assert client.get("/api/v1/search", params={"q": "cloud", "mode": "keyword"}, headers=b["headers"]).json()["total"] == 0
    assert client.get("/api/v1/search", params={"q": "cloud costs", "mode": "semantic"}, headers=b["headers"]).json()["total"] == 0
    fid = client.get(f"/api/v1/content/{cid}", headers=a["headers"]).json()["screenshot_file_id"]
    assert client.get(f"/api/v1/files/{fid}/link", headers=b["headers"]).status_code == 404
    job = client.get(f"/api/v1/content/{cid}", headers=a["headers"]).json()["latest_job_id"]
    assert client.get(f"/api/v1/jobs/{job}", headers=b["headers"]).status_code == 404
    # the same screenshot is NOT a duplicate for a different user
    assert upload(client, b, CLOUD).status_code == 202


def test_update_list_filters_delete_and_r2_cleanup(client, user, s3):
    H = user["headers"]
    cid = make(client, user, CLOUD)
    c = client.get(f"/api/v1/content/{cid}", headers=H).json()
    key_count = len(s3.list_objects_v2(Bucket="archivora-test").get("Contents", []))
    assert key_count == 1

    tree = client.get("/api/v1/repository/tree", headers=H).json()
    fin = next(d for d in tree if d["slug"] == "finance-economy")
    topic = fin["topics"][0]
    r = client.patch(f"/api/v1/content/{cid}", headers=H, json={"domain_id": fin["id"], "topic_id": topic["id"], "tags": ["My Tag", "second"], "title": "Mine"})
    assert r.status_code == 200 and r.json()["domain"]["slug"] == "finance-economy" and r.json()["classification_source"] == "user"
    assert sorted(r.json()["tags"]) == ["My Tag", "second"]
    # mismatched topic/domain rejected
    cloud_dom = next(d for d in tree if d["slug"] == "cloud-devops")
    bad = client.patch(f"/api/v1/content/{cid}", headers=H, json={"domain_id": cloud_dom["id"], "topic_id": topic["id"]})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "topic_domain_mismatch"

    assert client.get("/api/v1/content", params={"tag": "second"}, headers=H).json()["total"] == 1
    assert client.get("/api/v1/content", params={"domain_id": fin["id"]}, headers=H).json()["total"] == 1
    assert client.get("/api/v1/content", params={"source_kind": "url"}, headers=H).json()["total"] == 0
    assert client.get(f"/api/v1/repository/domains/{fin['id']}/content", headers=H).json()["total"] == 1
    # edited title is searchable
    assert client.get("/api/v1/search", params={"q": "Mine", "mode": "keyword"}, headers=H).json()["total"] == 1

    # user reprocess keeps the user's classification
    rp = client.post(f"/api/v1/content/{cid}/reprocess", headers=H)
    assert rp.status_code == 202
    assert client.get(f"/api/v1/content/{cid}", headers=H).json()["domain"]["slug"] == "finance-economy"
    assert client.get(f"/api/v1/content/{cid}", headers=H).json()["analysis"]["summary"]

    assert client.delete(f"/api/v1/content/{cid}", headers=H).status_code == 204
    assert client.get(f"/api/v1/content/{cid}", headers=H).status_code == 404
    assert "Contents" not in s3.list_objects_v2(Bucket="archivora-test")  # R2 object removed too
    assert client.get("/api/v1/repository/tags", headers=H).json() == []


def test_near_duplicate_flagged_not_blocked(client, user):
    H = user["headers"]
    a = make(client, user, CLOUD)
    b = make(client, user, CLOUD + " Also review data transfer charges.")
    cb = client.get(f"/api/v1/content/{b}", headers=H).json()
    assert cb["status"] in ("completed", "review_required") and cb["duplicate_of_id"] == a and cb["duplicate_score"] > 0.9
    assert client.get("/api/v1/content", params={"duplicates_only": True}, headers=H).json()["total"] == 1
    sim = client.get(f"/api/v1/content/{b}/similar", headers=H).json()
    assert sim and sim[0]["content"]["id"] == a
    assert make(client, user, HEALTH)  # unrelated post is not flagged
    assert client.get("/api/v1/content", params={"duplicates_only": True}, headers=H).json()["total"] == 1
