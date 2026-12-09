"""Reading text out of screenshots / images (and scanned PDFs) with Gemini's vision input."""
from __future__ import annotations

from app.config import get_settings
from app.core.text import clean_text
from app.integrations.gemini import prompts
from app.integrations.gemini.client import get_ai_client
from app.schemas.ai_output import DocumentText, OCRResult


def ocr_image(data: bytes, mime: str) -> OCRResult:
    result, _ = get_ai_client().generate_structured(system=prompts.OCR_SYSTEM, prompt=prompts.OCR_USER, schema=OCRResult,
                                                    media=[(data, mime)])
    result.text = clean_text(result.text, get_settings().max_text_chars)
    return result


def read_scanned_pdf(data: bytes) -> DocumentText:
    """For PDFs without a text layer: Gemini reads the PDF directly."""
    result, _ = get_ai_client().generate_structured(system=prompts.PDF_TEXT_SYSTEM, prompt="Extract the document text.",
                                                    schema=DocumentText, media=[(data, "application/pdf")])
    result.text = clean_text(result.text, get_settings().max_text_chars)
    return result
