"""Plain-text extraction from documents (PDF, DOCX, PPTX)."""
from __future__ import annotations

import io
from dataclasses import dataclass

from app.config import get_settings
from app.core.exceptions import PermanentError
from app.core.text import clean_text
from app.models.enums import AttachmentKind, DocumentKind


@dataclass
class ExtractedText:
    text: str
    method: str
    page_count: int | None = None
    kind: DocumentKind = DocumentKind.PDF


def extract_pdf(data: bytes) -> ExtractedText:
    from pypdf import PdfReader
    from pypdf.errors import PyPdfError

    s = get_settings()
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise PermanentError("The PDF is password protected.", code="encrypted_document")
        pages = len(reader.pages)
        parts = []
        for page in reader.pages[: s.max_pdf_pages]:
            parts.append(page.extract_text() or "")
    except PermanentError:
        raise
    except (PyPdfError, ValueError, KeyError, OSError) as exc:
        raise PermanentError("The PDF could not be read.", code="unreadable_document") from exc
    return ExtractedText(clean_text("\n\n".join(parts), s.max_text_chars), "pypdf", pages, DocumentKind.PDF)


def extract_docx(data: bytes) -> ExtractedText:
    import docx

    try:
        d = docx.Document(io.BytesIO(data))
    except Exception as exc:
        raise PermanentError("The Word document could not be read.", code="unreadable_document") from exc
    parts = [p.text for p in d.paragraphs if p.text.strip()]
    for table in d.tables:
        for row in table.rows:
            parts.append(" | ".join(c.text.strip() for c in row.cells if c.text.strip()))
    return ExtractedText(clean_text("\n".join(parts), get_settings().max_text_chars), "python-docx", None, DocumentKind.DOCX)


def extract_pptx(data: bytes) -> ExtractedText:
    from pptx import Presentation

    try:
        prs = Presentation(io.BytesIO(data))
    except Exception as exc:
        raise PermanentError("The presentation could not be read.", code="unreadable_document") from exc
    parts, n = [], 0
    for n, slide in enumerate(prs.slides, start=1):
        parts.append(f"[Slide {n}]")
        for shape in slide.shapes:
            if shape.has_text_frame and shape.text_frame.text.strip():
                parts.append(shape.text_frame.text)
            if getattr(shape, "has_table", False) and shape.has_table:
                for row in shape.table.rows:
                    parts.append(" | ".join(c.text.strip() for c in row.cells if c.text.strip()))
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip():
            parts.append(slide.notes_slide.notes_text_frame.text)
    return ExtractedText(clean_text("\n".join(parts), get_settings().max_text_chars), "python-pptx", n, DocumentKind.PPTX)


def extract_text(kind: AttachmentKind, data: bytes) -> ExtractedText:
    if kind == AttachmentKind.PDF:
        return extract_pdf(data)
    if kind == AttachmentKind.DOCX:
        return extract_docx(data)
    if kind == AttachmentKind.PPTX:
        return extract_pptx(data)
    raise PermanentError(f"No text extractor for {kind}", code="unsupported_file_type")
