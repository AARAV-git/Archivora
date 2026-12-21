"""AWS Amazon Bedrock fallback client: structured JSON generation (text + images/PDF) and embeddings."""
from __future__ import annotations

import json
import logging
import re
from typing import TypeVar

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError
from pydantic import BaseModel, ValidationError

from app.config import get_settings
from app.core.exceptions import PermanentError, TransientError
from app.integrations.gemini.client import Usage, l2_normalize

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

_IMAGE_FORMATS = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/jpg": "jpeg",
    "image/webp": "webp",
    "image/gif": "gif",
}


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL | re.IGNORECASE)
    return match.group(1).strip() if match else text


class BedrockClient:
    def __init__(self):
        s = get_settings()
        self._s = s
        self.model_name = s.bedrock_model
        self.embedding_model_name = s.bedrock_embedding_model
        region = s.bedrock_region or s.aws_region
        self._client = boto3.client(
            "bedrock-runtime",
            region_name=region,
            config=BotoConfig(
                read_timeout=s.gemini_timeout_seconds,
                retries={"max_attempts": 3, "mode": "standard"},
            ),
        )

    def _map_media(self, media: list[tuple[bytes, str]] | None) -> list[dict]:
        blocks: list[dict] = []
        for idx, (data, mime) in enumerate(media or []):
            mime_l = mime.lower()
            if mime_l in _IMAGE_FORMATS:
                blocks.append({
                    "image": {
                        "format": _IMAGE_FORMATS[mime_l],
                        "source": {"bytes": data},
                    }
                })
            elif mime_l == "application/pdf":
                blocks.append({
                    "document": {
                        "format": "pdf",
                        "name": f"attachment-{idx + 1}",
                        "source": {"bytes": data},
                    }
                })
        return blocks

    def generate_structured(
        self,
        *,
        system: str,
        prompt: str,
        schema: type[T],
        media: list[tuple[bytes, str]] | None = None,
    ) -> tuple[T, Usage]:
        schema_json = json.dumps(schema.model_json_schema(), separators=(",", ":"))
        system_with_schema = (
            f"{system}\n\n"
            "Return ONLY a single valid JSON object matching this JSON Schema (no markdown fences, no prose):\n"
            f"{schema_json}"
        )
        media_blocks = self._map_media(media)
        current_prompt = prompt
        last_error: Exception | None = None

        for attempt in range(2):
            content = [*media_blocks, {"text": current_prompt}]
            try:
                resp = self._client.converse(
                    modelId=self.model_name,
                    system=[{"text": system_with_schema}],
                    messages=[{"role": "user", "content": content}],
                    inferenceConfig={
                        "maxTokens": self._s.gemini_max_output_tokens,
                        "temperature": 0.2,
                    },
                )
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in ("ThrottlingException", "ServiceUnavailableException", "InternalServerException"):
                    raise TransientError(f"Bedrock unavailable ({code})") from exc
                raise PermanentError(f"Bedrock rejected request ({code})", code="ai_request_rejected") from exc
            except BotoCoreError as exc:
                raise TransientError("Bedrock network error") from exc

            usage_meta = resp.get("usage", {})
            usage = Usage(
                prompt_tokens=usage_meta.get("inputTokens"),
                output_tokens=usage_meta.get("outputTokens"),
            )
            parts = resp.get("output", {}).get("message", {}).get("content", [])
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
            cleaned = _strip_json_fences(text)
            if not cleaned:
                raise PermanentError("Bedrock returned empty response", code="ai_blocked")
            try:
                return schema.model_validate_json(cleaned), usage
            except ValidationError as exc:
                last_error = exc
                log.warning("bedrock output failed schema validation", extra={"attempt": attempt})
                current_prompt = (
                    f"{prompt}\n\nYour previous answer was invalid JSON for the schema. "
                    "Answer again with ONLY valid JSON matching the schema."
                )

        raise PermanentError(f"Bedrock output failed validation: {last_error}", code="ai_invalid_output")

    def embed(self, texts: list[str], *, query: bool = False) -> list[list[float]]:
        if not texts:
            return []
        target_dim = self._s.embedding_dim
        # Titan Text Embeddings v2 supports 256, 512, or 1024; request 1024 and slice/normalize if target_dim < 1024.
        request_dim = 1024 if target_dim > 512 else (512 if target_dim > 256 else 256)
        out: list[list[float]] = []
        for text in texts:
            body = json.dumps({
                "inputText": text,
                "dimensions": request_dim,
                "normalize": True,
            })
            try:
                resp = self._client.invoke_model(
                    modelId=self.embedding_model_name,
                    contentType="application/json",
                    accept="application/json",
                    body=body,
                )
                payload = json.loads(resp["body"].read())
                vec = list(payload["embedding"])
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in ("ThrottlingException", "ServiceUnavailableException", "InternalServerException"):
                    raise TransientError(f"Bedrock embed unavailable ({code})") from exc
                raise PermanentError(f"Bedrock embed rejected ({code})", code="ai_request_rejected") from exc
            except BotoCoreError as exc:
                raise TransientError("Bedrock embed network error") from exc

            if len(vec) > target_dim:
                vec = vec[:target_dim]
            out.append(l2_normalize(vec))
        return out
