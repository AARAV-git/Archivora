from tests.conftest import png_with_text

CLOUD = ("Cutting cloud costs: we reduced our AWS bill by 38% in one quarter. First, rightsize idle instances. "
         "Second, buy reserved capacity for steady workloads. Third, set budgets and alerts on every cloud account.")


def upload(client, user, text, name="shot.png", key=None):
    headers = dict(user["headers"])
    if key:
        headers["Idempotency-Key"] = key
    return client.post("/api/v1/ingestions/screenshots", headers=headers, files={"file": (name, png_with_text(text), "image/png")})


def test_screenshot_end_to_end(client, user):
    r = upload(client, user, CLOUD)
    assert r.status_code == 202, r.text
    body = r.json()
    job = client.get(f"/api/v1/jobs/{body['job_id']}", headers=user["headers"]).json()
    assert job["status"] == "completed", (job["status"], job["step_states"], job["error_code"], client.get(f"/api/v1/content/{body['content_id']}", headers=user["headers"]).json().get("review_reason"))
    assert job["progress"] == 100 and [e["stage"] for e in job["events"]][-1] == "finalize"

    c = client.get(f"/api/v1/content/{body['content_id']}", headers=user["headers"]).json()
    assert c["status"] == "completed"
    assert "38%" in c["text_content"] and c["analysis"]["summary"]
    assert c["domain"]["slug"] == "cloud-devops" and c["topic"]["name"] == "Cloud Cost Optimization"
    assert c["tags"] and c["screenshot_file_id"]

    # file link is a signed URL, owner only
    link = client.get(f"/api/v1/files/{c['screenshot_file_id']}/link", headers=user["headers"])
    assert link.status_code == 200 and "X-Amz-Signature" in link.json()["url"]


def test_idempotency_and_duplicate_screenshot(client, user):
    a = upload(client, user, CLOUD, key="idem-key-0001").json()
    b = upload(client, user, CLOUD, key="idem-key-0001").json()
    assert b["reused"] and b["job_id"] == a["job_id"]
    dup = upload(client, user, CLOUD)
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "duplicate_content"
    assert dup.json()["error"]["details"]["content_id"] == a["content_id"]


def test_bad_uploads(client, user):
    h = user["headers"]
    r = client.post("/api/v1/ingestions/screenshots", headers=h, files={"file": ("x.png", b"not an image at all", "image/png")})
    assert r.status_code == 415
    r = client.post("/api/v1/ingestions/screenshots", headers=h, files={"file": ("x.png", b"", "image/png")})
    assert r.status_code == 422
    r = client.post("/api/v1/ingestions/screenshots", headers=h, files={"file": ("x.exe", png_with_text("hello world text"), "image/png")})
    assert r.status_code == 415 and r.json()["error"]["code"] == "extension_mismatch"


def test_unreadable_screenshot_fails_cleanly(client, user):
    r = upload(client, user, "").json()
    job = client.get(f"/api/v1/jobs/{r['job_id']}", headers=user["headers"]).json()
    assert job["status"] == "failed" and job["error_code"] == "no_text_found"
