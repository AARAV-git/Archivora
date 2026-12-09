"""Small text helpers shared by services."""
from __future__ import annotations

import hashlib
import re
import unicodedata

_WS = re.compile(r"[ \t\u00a0]+")
_NL = re.compile(r"\n{3,}")
_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_text(text: str, max_chars: int | None = None) -> str:
    """Normalise whitespace / control characters but keep paragraph structure."""
    text = unicodedata.normalize("NFC", text or "")
    text = _CTRL.sub("", text.replace("\r\n", "\n").replace("\r", "\n"))
    text = "\n".join(_WS.sub(" ", line).strip() for line in text.split("\n"))
    text = _NL.sub("\n\n", text).strip()
    return text[:max_chars] if max_chars else text


def content_hash(text: str) -> str:
    """Stable fingerprint of a post's wording (case / spacing / punctuation insensitive)."""
    norm = re.sub(r"[^\w]+", " ", unicodedata.normalize("NFKC", text).lower()).strip()
    return hashlib.sha256(norm.encode()).hexdigest()


def slugify(value: str, max_len: int = 60) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    value = re.sub(r"[^a-zA-Z0-9]+", "-", value.lower()).strip("-")
    return value[:max_len].strip("-")


def chunk_text(text: str, size: int = 1200, overlap: int = 150, max_chunks: int = 20) -> list[str]:
    """Paragraph-aware chunking for embeddings."""
    paras = [p.strip() for p in text.split("\n") if p.strip()]
    chunks, cur = [], ""
    for p in paras:
        while len(p) > size:  # very long paragraph: hard split on whitespace
            cut = p.rfind(" ", 0, size)
            cut = cut if cut > size // 2 else size
            if cur:
                chunks.append(cur)
                cur = ""
            chunks.append(p[:cut])
            p = p[max(0, cut - overlap):].lstrip() if len(p) > cut else ""
        if not p:
            continue
        if len(cur) + len(p) + 1 <= size:
            cur = f"{cur}\n{p}".strip()
        else:
            if cur:
                chunks.append(cur)
            cur = p
    if cur:
        chunks.append(cur)
    return chunks[:max_chunks]
