"""Turns the raw model answer into clean, bounded summary fields."""
from __future__ import annotations

import re

from app.schemas.ai_output import AIAnalysis


def _tidy(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def finalize_summary(a: AIAnalysis) -> tuple[str, list[str]]:
    summary = _tidy(a.summary)
    if len(summary) > 600:
        cut = summary[:600]
        summary = (cut[: cut.rfind(". ") + 1] if ". " in cut[300:] or cut.rfind(". ") > 300 else cut.rstrip() + "…")
    points, seen = [], set()
    for p in a.key_points:
        p = _tidy(p)[:400]
        if p and p.lower() not in seen:
            seen.add(p.lower())
            points.append(p)
    return summary, points[:7]
