"""Deterministic offline stand-in for Gemini (AI_PROVIDER=fake): used by tests and for running the stack
without an API key. It is NOT meant to be smart; it makes the whole pipeline exercisable."""
from __future__ import annotations

import hashlib
import json
import re
from collections import Counter

from app.config import get_settings
from app.integrations.gemini.client import Usage, l2_normalize
from app.schemas.ai_output import AIAnalysis, DocumentText, OCRResult

_STOP = set("the a an and or of to in on for with is are was were be this that it as at by from your you we our i not no can will "
            "how what why when who which into about more most than then them they their there have has had do does did just".split())

_DOMAIN_HINTS = {
    "ai-ml": ["ai", "llm", "model", "machine", "learning", "neural", "gpt", "gemini", "embedding", "transformer"],
    "cloud-devops": ["cloud", "aws", "azure", "kubernetes", "devops", "docker", "terraform", "cost", "costs", "infrastructure"],
    "finance": ["finance", "bank", "invest", "investment", "stock", "revenue", "funding", "market", "budget"],
    "healthcare": ["health", "healthcare", "patient", "clinical", "hospital", "medical", "drug"],
    "cybersecurity": ["security", "breach", "vulnerability", "phishing", "malware", "encryption"],
    "marketing-sales": ["marketing", "sales", "brand", "campaign", "customers", "growth"],
}


def _words(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-zA-Z][a-zA-Z0-9\-]{1,}", text.lower()) if w not in _STOP]


def fake_embed_text(text: str, dim: int) -> list[float]:
    vec = [0.0] * dim
    for w in _words(text):
        feats = [("w", w, 1.0)] + [("t", w[i:i + 3], 0.5) for i in range(max(0, len(w) - 2))]
        for kind, f, weight in feats:
            h = int(hashlib.md5(f"{kind}:{f}".encode()).hexdigest(), 16)
            vec[h % dim] += weight * (1 if (h >> 64) & 1 else -1)
    return l2_normalize(vec) if any(vec) else [1.0] + [0.0] * (dim - 1)


class FakeAIClient:
    model_name = "fake-gemini"
    embedding_model_name = "fake-embedding"

    def generate_structured(self, *, system: str, prompt: str, schema, media=None):
        if schema is OCRResult:
            return self._ocr(media or []), Usage(10, 10)
        if schema is DocumentText:
            return DocumentText(text="Extracted document text " + hashlib.md5(media[0][0]).hexdigest()[:6] if media else "",
                                visual_description=None), Usage(10, 10)
        if schema is AIAnalysis:
            return self._analysis(prompt), Usage(len(prompt) // 4, 120)
        raise NotImplementedError(schema)

    def _ocr(self, media):
        data = media[0][0] if media else b""
        # tests embed the "screenshot text" as an ASCII marker inside the PNG/JPEG comment area
        m = re.search(rb"ARCHIVORA_TEXT:(.*?):END", data, re.S)
        text = m.group(1).decode("utf-8", "ignore") if m else ""
        if m and text.strip() == "NOT_A_POST":
            return OCRResult(text="", is_linkedin_post=False, confidence=0.2)
        return OCRResult(text=text, author_name="Test Author" if text else None, author_headline="Engineer at Example" if text else None,
                         visual_description="A simple chart" if "chart" in text.lower() else None,
                         language="en", is_linkedin_post=bool(text), confidence=0.93 if text else 0.1)

    def _analysis(self, prompt: str) -> AIAnalysis:
        post = re.search(r"<post>\n(.*?)\n</post>", prompt, re.S)
        text = post.group(1) if post else prompt
        words = _words(text)
        domains = re.findall(r"^- ([a-z0-9\-]+):", prompt, re.M)
        scores = {d: sum(text.lower().count(h) for h in hints) for d, hints in _DOMAIN_HINTS.items() if d in domains}
        best = max(scores, key=scores.get) if scores and max(scores.values()) > 0 else "other"
        confidence = 0.85 if best != "other" else 0.4
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
        summary = " ".join(sentences[:2])[:590] or "Short post."
        if len(summary) < 10:
            summary = (summary + " (short post)")
        common = [w for w, _ in Counter(words).most_common(6)]
        topic = {"ai-ml": "Applied AI", "cloud-devops": "Cloud Cost Optimization", "finance": "Markets", "healthcare": "Digital Health",
                 "cybersecurity": "Threats", "marketing-sales": "Growth"}.get(best, "General")
        a = AIAnalysis(title=(sentences[0] if sentences else "Untitled")[:100] or "Untitled", summary=summary,
                       key_points=sentences[:4] or [summary], tags=common, domain=best, topic=topic, confidence=confidence,
                       content_type="text_post", language="en", entities=[w.title() for w in common[:3]])
        return a

    def embed(self, texts, *, query: bool = False):
        dim = get_settings().embedding_dim
        return [fake_embed_text(t, dim) for t in texts]
