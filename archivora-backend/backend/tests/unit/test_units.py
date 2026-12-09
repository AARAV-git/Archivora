import io
import zipfile

import pytest

from app.core import security
from app.core.exceptions import PayloadTooLargeError, UnauthorizedError, UnsupportedMediaError, ValidationFailedError
from app.core.rate_limit import parse_limit
from app.core.text import chunk_text, clean_text, content_hash, slugify
from app.models.enums import AttachmentKind
from app.schemas.ai_output import AIAnalysis
from app.services.ingestion import linkedin
from app.services.validation import ALL_KINDS, IMAGE_KINDS, safe_filename, sniff_format, validate_upload
from tests.conftest import png_with_text


@pytest.mark.parametrize("raw,pid", [
    ("https://www.linkedin.com/posts/jane_cloud-activity-7123456789012345678-AbCd?utm_source=share", "7123456789012345678"),
    ("linkedin.com/feed/update/urn:li:activity:7123456789012345678/", "7123456789012345678"),
    ("https://www.linkedin.com/feed/update/urn%3Ali%3Aactivity%3A7123456789012345678", "7123456789012345678"),
    ("https://in.linkedin.com/posts/x-ugcPost-7123456789012345678-zz", "7123456789012345678"),
])
def test_linkedin_urls_normalise(raw, pid):
    p = linkedin.parse_linkedin_url(raw)
    assert p.external_id == pid and p.canonical_url.endswith(f"urn:li:activity:{pid}/")


@pytest.mark.parametrize("bad", ["https://evil.com/posts/a-activity-7123456789012345678", "https://linkedin.com.evil.io/posts/a-activity-7123456789012345678",
                                 "https://user:pw@www.linkedin.com/posts/a-activity-7123456789012345678", "ftp://linkedin.com/posts/a-activity-7123456789012345678",
                                 "https://www.linkedin.com/in/someone", "http://127.0.0.1/", ""])
def test_linkedin_urls_rejected(bad):
    with pytest.raises(ValidationFailedError):
        linkedin.parse_linkedin_url(bad)


def test_ssrf_guards(monkeypatch):
    assert not linkedin._allowed_hop("http://www.linkedin.com/x", True)          # not https
    assert not linkedin._allowed_hop("https://169.254.169.254/latest/meta-data", True)
    assert not linkedin._allowed_hop("https://localhost/", True)
    assert not linkedin._allowed_hop("https://lnkd.in/x", False)                  # short links only when allowed
    monkeypatch.setattr(linkedin, "_host_is_public", lambda h: False)             # DNS resolving to a private IP
    assert not linkedin._allowed_hop("https://www.linkedin.com/x", True)
    monkeypatch.setattr(linkedin, "_host_is_public", lambda h: True)
    assert linkedin._allowed_hop("https://www.linkedin.com/x", True)


def test_html_parsing_jsonld_og_and_authwall():
    ld = '<html><head><title>x | LinkedIn</title><script type="application/ld+json">{"@type":"SocialMediaPosting","articleBody":"A real post body that is long enough to keep.","headline":"Head","author":{"name":"Ann","url":"https://www.linkedin.com/in/ann"},"datePublished":"2026-01-02T03:04:05Z"}</script></head></html>'
    r = linkedin.parse_post_html(ld)
    assert r.status == "fetched" and r.author_name == "Ann" and r.posted_at.year == 2026 and not r.truncated
    og = '<html><head><meta property="og:description" content="Short teaser of a post that goes on and on…"><meta property="og:title" content="T | LinkedIn"></head></html>'
    r = linkedin.parse_post_html(og)
    assert r.status == "fetched" and r.truncated and r.title == "T"
    assert linkedin.parse_post_html("<html><head><title>Sign Up | LinkedIn</title></head></html>").status == "restricted"
    assert linkedin.parse_post_html("<html><head></head><body>nothing</body></html>").status == "restricted"


def test_file_sniffing_and_validation():
    png = png_with_text("hello")
    assert sniff_format(png) == "png" and sniff_format(b"%PDF-1.7 ...") == "pdf" and sniff_format(b"MZ\x90") is None
    vf = validate_upload("a.PNG", "image/png", png, allowed=IMAGE_KINDS)
    assert vf.kind == AttachmentKind.IMAGE and vf.width == 120 and len(vf.sha256) == 64
    with pytest.raises(UnsupportedMediaError):  # pdf not allowed where only images are
        validate_upload("a.pdf", "application/pdf", b"%PDF-1.4 x", allowed=IMAGE_KINDS)
    with pytest.raises(UnsupportedMediaError):  # name says jpg, content is png
        validate_upload("a.jpg", "image/jpeg", png, allowed=IMAGE_KINDS)
    with pytest.raises(ValidationFailedError):
        validate_upload("a.png", "image/png", b"", allowed=IMAGE_KINDS)
    assert safe_filename("../../etc/passwd") == "passwd" and safe_filename("a\x00b.png") == "ab.png"


def test_zip_bomb_rejected():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", "<w/>")
        z.writestr("bomb.bin", b"\0" * (60 * 1024 * 1024))
    with pytest.raises(UnsupportedMediaError):
        validate_upload("a.docx", None, buf.getvalue(), allowed=ALL_KINDS)


def test_text_helpers():
    assert clean_text("a \t b\r\n\r\n\r\n\r\nc\x00") == "a b\n\nc"
    assert content_hash("Hello,  World!") == content_hash("hello world")
    assert slugify("Cloud & DevOps!") == "cloud-devops"
    chunks = chunk_text("para one.\n" + "x" * 3000 + "\npara three.", size=1000)
    assert all(len(c) <= 1000 for c in chunks) and len(chunks) >= 3
    assert parse_limit("10/minute") == (10, 60) and parse_limit("5/hour") == (5, 3600)


def test_tokens_and_passwords(monkeypatch):
    import uuid
    uid = uuid.uuid4()
    tok = security.create_access_token(uid, "user")
    assert security.decode_token(tok, "access")["sub"] == str(uid)
    with pytest.raises(UnauthorizedError):
        security.decode_token(tok, "sse")                      # wrong token type
    with pytest.raises(UnauthorizedError):
        security.decode_token(tok + "x", "access")             # tampered
    h = security.hash_password("a" * 200)                      # longer than bcrypt's 72-byte limit
    assert security.verify_password("a" * 200, h) and not security.verify_password("a" * 199 + "b", h)


def test_ai_output_validation_is_strict_but_forgiving():
    a = AIAnalysis(title=" T ", summary="A long enough summary.", key_points=["a", " ", "b"], tags=["#AI", "ai", "Cloud Cost"], domain=" ai-ml ",
                   topic="X", confidence=7, content_type="weird")
    assert a.key_points == ["a", "b"] and a.tags == ["ai", "cloud cost"] and a.confidence == 1.0 and a.content_type == "other"
    with pytest.raises(Exception):
        AIAnalysis(title="T", summary="short", key_points=[], domain="d", topic="t", confidence=0.5)
