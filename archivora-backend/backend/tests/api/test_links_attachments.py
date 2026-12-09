import io
import json

import pytest

from app.core.exceptions import PermanentError
from app.services.ingestion import linkedin
from tests.api.test_pipeline import CLOUD, upload

URL = "https://www.linkedin.com/posts/jane-doe_cloud-activity-7123456789012345678-AbCd?utm_source=share"


def post_link(client, user, **extra):
    return client.post("/api/v1/ingestions/link", headers=user["headers"], json={"url": URL, **extra})


def test_link_with_fetch_success(client, user, monkeypatch):
    monkeypatch.setattr(linkedin, "fetch_post", lambda url: linkedin.FetchedPost(
        status="fetched", http_status=200, text=CLOUD, title="Cloud costs", author_name="Jane Doe"))
    r = post_link(client, user)
    assert r.status_code == 202
    c = client.get(f"/api/v1/content/{r.json()['content_id']}", headers=user["headers"]).json()
    assert c["status"] == "completed" and c["author_name"] == "Jane Doe" and c["source"]["fetch_status"] == "fetched"
    assert c["source"]["canonical_url"] == "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/"
    # the same post via a different URL form is a duplicate
    dup = client.post("/api/v1/ingestions/link", headers=user["headers"],
                      json={"url": "linkedin.com/feed/update/urn:li:activity:7123456789012345678"})
    assert dup.status_code == 409 and dup.json()["error"]["details"]["content_id"] == r.json()["content_id"]


def test_restricted_then_user_provides_text(client, user, monkeypatch):
    monkeypatch.setattr(linkedin, "fetch_post", lambda url: linkedin.FetchedPost(status="restricted", http_status=999, meta={"reason": "authwall"}))
    r = post_link(client, user).json()
    job = client.get(f"/api/v1/jobs/{r['job_id']}", headers=user["headers"]).json()
    assert job["status"] == "review_required" and job["error_code"] == "content_restricted"
    c = client.get(f"/api/v1/content/{r['content_id']}", headers=user["headers"]).json()
    assert c["review_reason"] == "content_restricted" and c["text_content"] is None

    ok = client.post(f"/api/v1/content/{r['content_id']}/provide-text", headers=user["headers"], json={"text": CLOUD})
    assert ok.status_code == 202
    c = client.get(f"/api/v1/content/{r['content_id']}", headers=user["headers"]).json()
    assert c["status"] == "completed" and c["analysis"] and c["source"]["fetch_status"] == "user_provided"
    # cannot overwrite a finished post this way
    assert client.post(f"/api/v1/content/{r['content_id']}/provide-text", headers=user["headers"], json={"text": CLOUD}).status_code == 409


def test_link_with_pasted_text_skips_fetch(client, user, monkeypatch):
    def boom(url):
        raise AssertionError("must not fetch when the user supplied the text")
    monkeypatch.setattr(linkedin, "fetch_post", boom)
    r = post_link(client, user, text=CLOUD)
    assert client.get(f"/api/v1/content/{r.json()['content_id']}", headers=user["headers"]).json()["status"] == "completed"


def test_invalid_links(client, user):
    for bad in ("https://example.com/posts/x-activity-7123456789012345678", "https://www.linkedin.com/in/someone", "not a url at all"):
        r = client.post("/api/v1/ingestions/link", headers=user["headers"], json={"url": bad})
        assert r.status_code == 422, bad


def _pdf(text):
    from fpdf import FPDF
    pdf = FPDF(); pdf.add_page(); pdf.set_font("Helvetica", size=12); pdf.multi_cell(0, 8, text)
    return bytes(pdf.output())


def _docx(text):
    import docx
    d = docx.Document(); d.add_paragraph(text); b = io.BytesIO(); d.save(b); return b.getvalue()


def _pptx(text):
    from pptx import Presentation
    p = Presentation(); s = p.slides.add_slide(p.slide_layouts[1]); s.shapes.title.text = "Deck"; s.placeholders[1].text = text
    b = io.BytesIO(); p.save(b); return b.getvalue()


@pytest.mark.parametrize("name,maker,mime", [
    ("report.pdf", _pdf, "application/pdf"),
    ("notes.docx", _docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("slides.pptx", _pptx, "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
])
def test_attachment_text_becomes_searchable(client, user, name, maker, mime):
    H = user["headers"]
    cid = upload(client, user, CLOUD).json()["content_id"]
    data = maker("Kubernetes autoscaling zebrafish methodology appendix")
    r = client.post(f"/api/v1/content/{cid}/attachments", headers=H, files={"file": (name, data, mime)})
    assert r.status_code == 202, r.text
    att = r.json()["attachment"]
    c = client.get(f"/api/v1/content/{cid}", headers=H).json()
    assert c["status"] in ("completed", "review_required")
    assert c["attachments"][0]["extraction_status"] == "completed"
    hit = client.get("/api/v1/search", params={"q": "zebrafish", "mode": "keyword"}, headers=H).json()
    assert hit["total"] == 1 and hit["items"][0]["content"]["id"] == cid
    # same file twice is rejected, then removal removes it from search
    assert client.post(f"/api/v1/content/{cid}/attachments", headers=H, files={"file": (name, data, mime)}).status_code == 409
    assert client.delete(f"/api/v1/content/{cid}/attachments/{att['id']}", headers=H).status_code == 204
    assert client.get("/api/v1/search", params={"q": "zebrafish", "mode": "keyword"}, headers=H).json()["total"] == 0


def test_attachment_rejects_wrong_type(client, user):
    cid = upload(client, user, CLOUD).json()["content_id"]
    r = client.post(f"/api/v1/content/{cid}/attachments", headers=user["headers"], files={"file": ("a.pdf", b"MZ\x90\x00 fake exe", "application/pdf")})
    assert r.status_code == 415
    r = client.post(f"/api/v1/content/{cid}/attachments", headers=user["headers"], files={"file": ("a.pdf", _docx("x"), "application/pdf")})
    assert r.status_code == 415  # docx bytes pretending to be a pdf


def test_ai_failure_degrades_to_partial_and_keyword_search_still_works(client, user, monkeypatch):
    from app.integrations.gemini.fake import FakeAIClient
    from app.schemas.ai_output import AIAnalysis
    orig = FakeAIClient.generate_structured

    def flaky(self, *, system, prompt, schema, media=None):
        if schema is AIAnalysis:
            raise PermanentError("model said no", code="ai_invalid_output")
        return orig(self, system=system, prompt=prompt, schema=schema, media=media)
    monkeypatch.setattr(FakeAIClient, "generate_structured", flaky)

    r = upload(client, user, CLOUD).json()
    job = client.get(f"/api/v1/jobs/{r['job_id']}", headers=user["headers"]).json()
    assert job["status"] == "partially_completed" and job["step_states"]["analyze"]["status"] == "failed"
    assert job["step_states"]["embed"]["status"] == "completed"
    assert client.get("/api/v1/search", params={"q": "reserved capacity", "mode": "keyword"}, headers=user["headers"]).json()["total"] == 1

    monkeypatch.setattr(FakeAIClient, "generate_structured", orig)  # AI recovers -> retry only re-runs the failed stage
    retry = client.post(f"/api/v1/jobs/{r['job_id']}/retry", headers=user["headers"])
    assert retry.status_code == 202
    job = client.get(f"/api/v1/jobs/{r['job_id']}", headers=user["headers"]).json()
    assert job["status"] == "completed" and job["step_states"]["extract"]["attempts"] == 1


def test_sse_stream_replay_ticket_and_resume(client, user):
    r = upload(client, user, CLOUD).json()
    H = user["headers"]
    with client.stream("GET", f"/api/v1/jobs/{r['job_id']}/events", headers=H) as resp:
        assert resp.status_code == 200 and resp.headers["content-type"].startswith("text/event-stream")
        text = "".join(resp.iter_text())
    events = [json.loads(l[6:]) for l in text.splitlines() if l.startswith("data: ") and '"stage"' in l]
    assert [e["stage"] for e in events][0] == "queued" and events[-1]["progress"] == 100
    assert "event: done" in text
    last_id = max(e["id"] for e in events)
    # resume after the last event => only the terminal 'done'
    with client.stream("GET", f"/api/v1/jobs/{r['job_id']}/events", headers={**H, "Last-Event-ID": str(events[1]["id"])}) as resp:
        resumed = "".join(resp.iter_text())
    assert resumed.count("event: progress") == len(events) - 2

    t = client.post(f"/api/v1/jobs/{r['job_id']}/events-ticket", headers=H).json()
    with client.stream("GET", f"/api/v1/jobs/{r['job_id']}/events", params={"ticket": t["ticket"]}) as resp:
        assert resp.status_code == 200
        "".join(resp.iter_text())
    # a ticket is not a login token, and not valid for other jobs / other users
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {t['ticket']}"}).status_code == 401
    assert client.get(f"/api/v1/jobs/{r['job_id']}/events").status_code == 401
