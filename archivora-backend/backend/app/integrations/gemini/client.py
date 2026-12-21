"""Google Gemini integration: structured JSON generation (text + images/PDF) and embeddings.

All callers use the `AIClient` interface, so tests and offline development use `FakeAIClient`
(AI_PROVIDER=fake) and never need a key.
"""
from __future__ import annotations

import logging
import math
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.config import get_settings
from app.core.exceptions import PermanentError, TransientError

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

EMBED_BATCH = 64


@dataclass
class Usage:
    prompt_tokens: int | None = None
    output_tokens: int | None = None


class AIClient(Protocol):
    model_name: str
    embedding_model_name: str

    def generate_structured(self, *, system: str, prompt: str, schema: type[T],
                            media: list[tuple[bytes, str]] | None = None) -> tuple[T, Usage]: ...

    def embed(self, texts: list[str], *, query: bool = False) -> list[list[float]]: ...


def l2_normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    return [x / norm for x in vec] if norm else vec


class GeminiClient:
    def __init__(self):
        from google import genai  # imported lazily so fake mode never needs the SDK configured
        from google.genai import types

        s = get_settings()
        if not s.gemini_api_key:
            raise PermanentError("GEMINI_API_KEY is not configured", code="ai_not_configured")
        self._types = types
        self._s = s
        self.model_name = s.gemini_model
        self.embedding_model_name = s.gemini_embedding_model
        self._client = genai.Client(
            api_key=s.gemini_api_key.get_secret_value(),
            http_options=types.HttpOptions(timeout=s.gemini_timeout_seconds * 1000),
        )

    # -- error mapping ---------------------------------------------------
    def _call(self, fn, what: str):
        from google.genai import errors

        delay = 1.0
        for attempt in range(self._s.gemini_max_retries + 1):
            try:
                return fn()
            except errors.APIError as exc:
                code = getattr(exc, "code", 0) or 0
                retryable = code in (408, 429, 500, 502, 503, 504)
                if retryable and attempt < self._s.gemini_max_retries:
                    log.warning("gemini %s retry", what, extra={"code": code, "attempt": attempt})
                    time.sleep(delay)
                    delay = min(delay * 2, 8)
                    continue
                if retryable:
                    raise TransientError(f"Gemini {what} unavailable ({code})") from exc
                raise PermanentError(f"Gemini {what} rejected the request ({code})", code="ai_request_rejected") from exc
            except (TimeoutError, ConnectionError, OSError) as exc:
                if attempt < self._s.gemini_max_retries:
                    time.sleep(delay)
                    delay = min(delay * 2, 8)
                    continue
                raise TransientError(f"Gemini {what} network error") from exc
            except Exception as exc:  # httpx timeouts etc. surface as various types
                name = exc.__class__.__name__
                if "Timeout" in name or "Connect" in name or "Read" in name:
                    if attempt < self._s.gemini_max_retries:
                        time.sleep(delay)
                        delay = min(delay * 2, 8)
                        continue
                    raise TransientError(f"Gemini {what} network error") from exc
                raise

    # -- generation ------------------------------------------------------
    def generate_structured(self, *, system: str, prompt: str, schema: type[T],
                            media: list[tuple[bytes, str]] | None = None) -> tuple[T, Usage]:
        t = self._types
        contents: list = [t.Part.from_bytes(data=data, mime_type=mime) for data, mime in (media or [])]
        contents.append(prompt)
        config = t.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_json_schema=schema.model_json_schema(),
            temperature=0.2,
            max_output_tokens=self._s.gemini_max_output_tokens,
        )
        last_error: Exception | None = None
        for attempt in range(2):  # one corrective retry if the JSON does not validate
            resp = self._call(lambda: self._client.models.generate_content(
                model=self.model_name, contents=contents, config=config), "generate_content")
            usage = Usage(getattr(resp.usage_metadata, "prompt_token_count", None),
                          getattr(resp.usage_metadata, "candidates_token_count", None))
            text = getattr(resp, "text", None)
            if not text:
                reason = getattr(getattr(resp, "prompt_feedback", None), "block_reason", None)
                raise PermanentError(f"Gemini returned no content (block_reason={reason})", code="ai_blocked")
            try:
                return schema.model_validate_json(text), usage
            except ValidationError as exc:
                last_error = exc
                log.warning("gemini output failed schema validation", extra={"attempt": attempt})
                contents = contents[:-1] + [prompt + "\n\nYour previous answer was invalid JSON for the schema. "
                                            "Answer again with ONLY valid JSON matching the schema."]
        raise PermanentError(f"Gemini output failed validation: {last_error}", code="ai_invalid_output")

    # -- embeddings ------------------------------------------------------
    def embed(self, texts: list[str], *, query: bool = False) -> list[list[float]]:
        if not texts:
            return []
        t = self._types
        cfg = t.EmbedContentConfig(task_type="RETRIEVAL_QUERY" if query else "RETRIEVAL_DOCUMENT",
                                   output_dimensionality=self._s.embedding_dim)
        out: list[list[float]] = []
        for i in range(0, len(texts), EMBED_BATCH):
            batch = texts[i:i + EMBED_BATCH]
            resp = self._call(lambda: self._client.models.embed_content(
                model=self.embedding_model_name, contents=batch, config=cfg), "embed_content")
            vectors = [list(e.values) for e in resp.embeddings]
            if len(vectors) != len(batch):
                raise PermanentError("Gemini returned a different number of embeddings than requested", code="ai_invalid_output")
            # Gemini only returns unit-length vectors at full size; truncated dimensions must be normalised.
            out.extend(l2_normalize(v) for v in vectors)
        return out


class FallbackAIClient:
    """Tries primary AI client (Gemini) and falls back to secondary (AWS Bedrock) on failure."""

    def __init__(self, primary: AIClient, fallback: AIClient):
        self._primary = primary
        self._fallback = fallback
        self.model_name = primary.model_name
        self.embedding_model_name = primary.embedding_model_name

    def generate_structured(
        self,
        *,
        system: str,
        prompt: str,
        schema: type[T],
        media: list[tuple[bytes, str]] | None = None,
    ) -> tuple[T, Usage]:
        try:
            return self._primary.generate_structured(
                system=system, prompt=prompt, schema=schema, media=media
            )
        except Exception as exc:
            log.warning(
                "primary AI generate_structured failed; falling back to AWS Bedrock",
                extra={"error": str(exc)},
            )
            return self._fallback.generate_structured(
                system=system, prompt=prompt, schema=schema, media=media
            )

    def embed(self, texts: list[str], *, query: bool = False) -> list[list[float]]:
        try:
            return self._primary.embed(texts, query=query)
        except Exception as exc:
            log.warning(
                "primary AI embed failed; falling back to AWS Bedrock",
                extra={"error": str(exc)},
            )
            return self._fallback.embed(texts, query=query)


@lru_cache
def get_ai_client() -> AIClient:
    s = get_settings()
    if s.ai_provider == "fake":
        from app.integrations.gemini.fake import FakeAIClient
        return FakeAIClient()

    primary = GeminiClient()
    if s.bedrock_fallback_enabled:
        from app.integrations.bedrock.client import BedrockClient
        return FallbackAIClient(primary, BedrockClient())
    return primary
