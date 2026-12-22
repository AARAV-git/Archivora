"""LinkedIn URL parsing + a deliberately polite, SSRF-safe page fetch.

We only read what LinkedIn serves to an ordinary unauthenticated visitor (public metadata / JSON-LD).
We never log in, never bypass an auth wall, never retry aggressively. When LinkedIn refuses, the caller
falls back to user-provided text (blueprint 4.1 step 4).
"""
from __future__ import annotations

import ipaddress
import json
import logging
import re
import socket
from dataclasses import dataclass, field
from datetime import datetime, timezone
from urllib.parse import parse_qs, unquote, urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from app.config import get_settings
from app.core.exceptions import ValidationFailedError

log = logging.getLogger(__name__)

SHORT_HOSTS = {"lnkd.in", "www.lnkd.in"}
_ID_RE = re.compile(r"(?:urn:li:(?:activity|ugcPost|share):|activity-|ugcPost-|share-)(\d{10,25})")
_POST_TYPES = {"socialmediaposting", "article", "newsarticle", "blogposting", "discussionforumposting"}
_GENERIC_TITLES = ("sign up | linkedin", "log in or sign up", "join linkedin", "linkedin: log in", "authwall")
_RESTRICTED_STATUSES = {401, 403, 429, 999}


@dataclass
class ParsedUrl:
    canonical_url: str
    external_id: str | None
    kind: str  # post | article | short
    resolved_url: str | None = None


@dataclass
class FetchedPost:
    status: str  # fetched | restricted | failed
    http_status: int | None = None
    text: str = ""
    title: str | None = None
    author_name: str | None = None
    author_headline: str | None = None
    author_profile_url: str | None = None
    posted_at: datetime | None = None
    truncated: bool = False
    image_urls: list[str] = field(default_factory=list)
    meta: dict = field(default_factory=dict)


def is_linkedin_host(host: str) -> bool:
    host = host.lower().rstrip(".")
    return host == "linkedin.com" or host.endswith(".linkedin.com")


def parse_linkedin_url(raw: str) -> ParsedUrl:
    raw = (raw or "").strip()
    if not re.match(r"^https?://", raw, re.I):
        raw = "https://" + raw if re.match(r"^(www\.)?(linkedin\.com|lnkd\.in)/", raw, re.I) else raw
    try:
        u = urlparse(raw)
        host = (u.hostname or "").lower()
    except ValueError:
        raise ValidationFailedError("That does not look like a valid URL.", code="invalid_url")
    if u.scheme not in ("http", "https") or u.username or u.password:
        raise ValidationFailedError("Only plain http(s) LinkedIn links are accepted.", code="invalid_url")
    if host in SHORT_HOSTS:
        return ParsedUrl(canonical_url="https://lnkd.in" + (u.path or "/"), external_id=None, kind="short")
    if not is_linkedin_host(host):
        raise ValidationFailedError("Only linkedin.com post links can be saved.", code="invalid_url_domain")
    path = unquote(u.path)
    m = _ID_RE.search(path)
    if m:
        pid = m.group(1)
        return ParsedUrl(f"https://www.linkedin.com/feed/update/urn:li:activity:{pid}/", pid, "post")
    if path.startswith("/pulse/"):
        return ParsedUrl("https://www.linkedin.com" + path.rstrip("/"), None, "article")
    q = parse_qs(u.query)
    for v in q.get("updateEntityUrn", []) + q.get("urn", []):
        m = _ID_RE.search(unquote(v))
        if m:
            return ParsedUrl(f"https://www.linkedin.com/feed/update/urn:li:activity:{m.group(1)}/", m.group(1), "post")
    raise ValidationFailedError("This link does not point to a specific LinkedIn post or article.", code="invalid_url_path")


# --- SSRF-safe HTTP -----------------------------------------------------------
def _host_is_public(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            return False
    return True


def _allowed_hop(url: str, allow_short: bool) -> bool:
    u = urlparse(url)
    host = (u.hostname or "").lower()
    if u.scheme != "https" or u.username or u.password:
        return False
    if not (is_linkedin_host(host) or (allow_short and host in SHORT_HOSTS)):
        return False
    return _host_is_public(host)


def safe_get(url: str, *, allow_short: bool = True, max_hops: int = 4) -> tuple[httpx.Response | None, str, bytes]:
    """GET with manual redirect handling: every hop must stay on LinkedIn over https to a public IP."""
    s = get_settings()
    headers = {"User-Agent": s.linkedin_user_agent, "Accept": "text/html,application/xhtml+xml", "Accept-Language": "en"}
    current = url
    with httpx.Client(timeout=s.linkedin_fetch_timeout_seconds, follow_redirects=False, headers=headers) as client:
        for _ in range(max_hops + 1):
            if not _allowed_hop(current, allow_short):
                return None, current, b""
            with client.stream("GET", current) as resp:
                if resp.status_code in (301, 302, 303, 307, 308) and resp.headers.get("location"):
                    current = urljoin(current, resp.headers["location"])
                    continue
                body = bytearray()
                for chunk in resp.iter_bytes():
                    body.extend(chunk)
                    if len(body) > s.linkedin_fetch_max_bytes:
                        break
                return resp, current, bytes(body)
    return None, current, b""


def resolve_short_link(url: str) -> ParsedUrl:
    """lnkd.in links (what the mobile app copies) -> the real post URL."""
    try:
        resp, final_url, _ = safe_get(url)
    except httpx.HTTPError:
        raise ValidationFailedError("Could not resolve that short link. Paste the full linkedin.com post URL instead.", code="short_link_unresolved")
    if resp is None:
        raise ValidationFailedError("Could not resolve that short link. Paste the full linkedin.com post URL instead.", code="short_link_unresolved")
    parsed = parse_linkedin_url(final_url)
    if parsed.kind == "short":
        raise ValidationFailedError("Could not resolve that short link. Paste the full linkedin.com post URL instead.", code="short_link_unresolved")
    parsed.resolved_url = final_url
    return parsed


# --- parsing ------------------------------------------------------------------
def _parse_dt(v) -> datetime | None:
    if not v or not isinstance(v, str):
        return None
    try:
        dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _is_media_host(host: str) -> bool:
    host = host.lower().rstrip(".")
    return (
        is_linkedin_host(host)
        or host == "licdn.com"
        or host.endswith(".licdn.com")
    )


def _extract_jsonld_images(raw_image) -> list[str]:
    urls: list[str] = []
    items = raw_image if isinstance(raw_image, list) else [raw_image]
    for item in items:
        if isinstance(item, str) and item.startswith("https://"):
            urls.append(item)
        elif isinstance(item, dict):
            u = item.get("url") or item.get("contentUrl")
            if isinstance(u, str) and u.startswith("https://"):
                urls.append(u)
    return urls


def _is_post_media_url(url: str) -> bool:
    low = url.lower()
    if not low.startswith("https://"):
        return False
    if "static.licdn.com" in low or "profile-displayphoto-shrink_100" in low or "company-logo_100" in low:
        return False
    return True


def safe_get_media(url: str, *, max_bytes: int, max_hops: int = 3) -> tuple[bytes, str | None] | None:
    """Download a public LinkedIn/licdn.com image safely without following redirects off-domain or to private IPs."""
    s = get_settings()
    headers = {"User-Agent": s.linkedin_user_agent, "Accept": "image/*,*/*;q=0.8"}
    current = url
    try:
        with httpx.Client(timeout=s.linkedin_fetch_timeout_seconds, follow_redirects=False, headers=headers) as client:
            for _ in range(max_hops + 1):
                u = urlparse(current)
                host = (u.hostname or "").lower()
                if u.scheme != "https" or u.username or u.password or not _is_media_host(host) or not _host_is_public(host):
                    return None
                with client.stream("GET", current) as resp:
                    if resp.status_code in (301, 302, 303, 307, 308) and resp.headers.get("location"):
                        current = urljoin(current, resp.headers["location"])
                        continue
                    if resp.status_code >= 400:
                        return None
                    body = bytearray()
                    for chunk in resp.iter_bytes():
                        body.extend(chunk)
                        if len(body) > max_bytes:
                            return None
                    return bytes(body), resp.headers.get("content-type")
    except httpx.HTTPError:
        return None
    return None


def parse_post_html(html: str) -> FetchedPost:
    soup = BeautifulSoup(html, "html.parser")
    title_tag = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
    if any(g in title_tag.lower() for g in _GENERIC_TITLES):
        return FetchedPost(status="restricted", meta={"reason": "authwall_title"})

    out = FetchedPost(status="fetched")
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except (json.JSONDecodeError, TypeError):
            continue
        for node in (data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []):
            if not isinstance(node, dict):
                continue
            t = node.get("@type")
            t = (t[0] if isinstance(t, list) and t else t) or ""
            if str(t).lower() not in _POST_TYPES:
                continue
            body = node.get("articleBody") or node.get("text") or node.get("description") or ""
            if body:
                out.text = str(body)
            out.title = out.title or (node.get("headline") or node.get("name"))
            author = node.get("author")
            if isinstance(author, dict):
                out.author_name = author.get("name")
                out.author_profile_url = author.get("url")
                out.author_headline = author.get("jobTitle")
            out.posted_at = _parse_dt(node.get("datePublished"))
            for img_u in _extract_jsonld_images(node.get("image")):
                if _is_post_media_url(img_u) and img_u not in out.image_urls:
                    out.image_urls.append(img_u)
            out.meta["source"] = "json-ld"
            break
        if out.text:
            break

    if not out.text:
        og = soup.find("meta", property="og:description") or soup.find("meta", attrs={"name": "description"})
        if og and og.get("content"):
            out.text = og["content"]
            out.meta["source"] = "open-graph"
        ogt = soup.find("meta", property="og:title")
        if ogt and ogt.get("content") and not out.title:
            out.title = ogt["content"]

    for prop in ("og:image", "twitter:image"):
        for tag in soup.find_all("meta", attrs={"property": prop}) + soup.find_all("meta", attrs={"name": prop}):
            c = tag.get("content")
            if isinstance(c, str) and _is_post_media_url(c) and c not in out.image_urls:
                out.image_urls.append(c)
    out.image_urls = out.image_urls[:4]

    out.text = (out.text or "").strip()
    if len(out.text) < get_settings().min_post_text_chars:
        return FetchedPost(status="restricted", meta={"reason": "no_public_text"})
    out.truncated = out.meta.get("source") == "open-graph" and out.text.endswith(("…", "..."))
    if out.title:
        out.title = re.sub(r"\s*\|\s*LinkedIn\s*$", "", str(out.title)).strip()[:300]
    return out


def fetch_post_via_serpapi(canonical_url: str, original_url: str | None = None) -> FetchedPost | None:
    """Fallback when LinkedIn blocks direct server fetch: look up Google-indexed post snippet via SerpAPI."""
    s = get_settings()
    if not s.serpapi_api_key:
        return None
    api_key = s.serpapi_api_key.get_secret_value()
    m = _ID_RE.search(original_url or canonical_url)
    queries = []
    if m:
        queries.append(f"site:linkedin.com {m.group(1)}")
    clean_url = (original_url or canonical_url).split("?", 1)[0]
    queries.append(clean_url)
    if original_url and "/posts/" in original_url:
        slug_part = urlparse(original_url).path.split("/posts/", 1)[-1]
        author_slug = slug_part.split("_", 1)[0]
        words = re.sub(r"-(?:activity|ugcPost|share)-\d+.*$", "", slug_part.split("_", 1)[-1]).replace("-", " ").strip()
        if author_slug and words:
            queries.append(f"site:linkedin.com/posts/{author_slug} {words[:80]}")

    try:
        with httpx.Client(timeout=s.linkedin_fetch_timeout_seconds) as client:
            for q in queries:
                resp = client.get(
                    "https://serpapi.com/search.json",
                    params={"engine": "google", "q": q, "api_key": api_key, "num": 3},
                )
                if resp.status_code >= 400:
                    continue
                data = resp.json()
                for item in data.get("organic_results") or []:
                    snippet = (item.get("snippet") or "").strip()
                    title = (item.get("title") or "").strip()
                    if len(snippet) >= s.min_post_text_chars:
                        clean_title = re.sub(r"\s*\|\s*LinkedIn\s*$", "", title).strip()[:300] or None
                        return FetchedPost(
                            status="fetched",
                            http_status=200,
                            text=snippet,
                            title=clean_title,
                            truncated=True,
                            meta={"source": "serpapi_google"},
                        )
    except (httpx.HTTPError, ValueError):
        return None
    return None


def fetch_post(canonical_url: str, *, original_url: str | None = None) -> FetchedPost:
    s = get_settings()
    if not s.linkedin_fetch_enabled:
        return FetchedPost(status="restricted", meta={"reason": "fetch_disabled"})
    try:
        resp, final_url, body = safe_get(canonical_url, allow_short=False)
    except httpx.HTTPError as exc:
        return FetchedPost(status="failed", meta={"reason": exc.__class__.__name__})
    if resp is None:
        return FetchedPost(status="restricted", meta={"reason": "blocked_destination"})
    path = urlparse(final_url).path.lower()
    if resp.status_code in _RESTRICTED_STATUSES or any(p in path for p in ("/authwall", "/login", "/uas/", "/checkpoint")):
        serp = fetch_post_via_serpapi(canonical_url, original_url)
        if serp is not None:
            return serp
        return FetchedPost(status="restricted", http_status=resp.status_code, meta={"reason": "authwall"})
    if resp.status_code >= 400:
        return FetchedPost(status="failed", http_status=resp.status_code, meta={"reason": f"http_{resp.status_code}"})
    result = parse_post_html(body.decode(resp.encoding or "utf-8", errors="replace"))
    result.http_status = resp.status_code
    if result.status == "restricted":
        serp = fetch_post_via_serpapi(canonical_url, original_url)
        if serp is not None:
            return serp
    return result
