"""Reusable input safety checks: file type (by content, not by name), size, image sanity, zip bombs, malware hook."""
from __future__ import annotations

import hashlib
import io
import logging
import re
import socket
import struct
import zipfile
from dataclasses import dataclass

from PIL import Image, UnidentifiedImageError

from app.config import get_settings
from app.core.exceptions import PayloadTooLargeError, ServiceUnavailableError, UnsupportedMediaError, ValidationFailedError
from app.models.enums import AttachmentKind

log = logging.getLogger(__name__)

IMAGE_KINDS = {AttachmentKind.IMAGE}
ALL_KINDS = {AttachmentKind.IMAGE, AttachmentKind.PDF, AttachmentKind.DOCX, AttachmentKind.PPTX}

_MIME = {"png": "image/png", "jpeg": "image/jpeg", "webp": "image/webp", "pdf": "application/pdf",
         "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
         "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"}
_EXT = {"png": ".png", "jpeg": ".jpg", "webp": ".webp", "pdf": ".pdf", "docx": ".docx", "pptx": ".pptx"}
_ALLOWED_EXTS = {"png": {".png"}, "jpeg": {".jpg", ".jpeg"}, "webp": {".webp"}, "pdf": {".pdf"}, "docx": {".docx"}, "pptx": {".pptx"}}


@dataclass
class ValidatedFile:
    fmt: str  # png|jpeg|webp|pdf|docx|pptx
    kind: AttachmentKind
    content_type: str
    extension: str
    size: int
    sha256: str
    filename: str
    width: int | None = None
    height: int | None = None


def safe_filename(name: str | None, default: str = "upload") -> str:
    name = (name or default).replace("\\", "/").split("/")[-1]
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip().strip(".")
    return (name or default)[:200]


def sniff_format(data: bytes) -> str | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"PK\x03\x04"):
        try:
            names = set(zipfile.ZipFile(io.BytesIO(data)).namelist())
        except zipfile.BadZipFile:
            return None
        if "word/document.xml" in names:
            return "docx"
        if "ppt/presentation.xml" in names:
            return "pptx"
    return None


def check_zip_safety(data: bytes) -> None:
    s = get_settings()
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise UnsupportedMediaError("The file is not a valid Office document.", code="invalid_file")
    infos = zf.infolist()
    total = sum(i.file_size for i in infos)
    if len(infos) > 5000 or total > s.max_office_uncompressed_mb * 1024 * 1024:
        raise PayloadTooLargeError("The document expands to an unsafe size.", code="unsafe_archive")
    if len(data) and total / max(len(data), 1) > 200:
        raise UnsupportedMediaError("The document looks like a compression bomb.", code="unsafe_archive")


def check_image(data: bytes) -> tuple[int, int]:
    s = get_settings()
    try:
        with Image.open(io.BytesIO(data)) as im:
            w, h = im.size
            if w * h > s.max_image_pixels:
                raise PayloadTooLargeError("The image has too many pixels.", code="image_too_large")
            if w < 50 or h < 50:
                raise ValidationFailedError("The image is too small to contain a readable post.", code="image_too_small")
            im.verify()
        return w, h
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        raise UnsupportedMediaError("The file is not a valid image.", code="invalid_file")


def validate_upload(filename: str | None, declared_content_type: str | None, data: bytes, *, allowed: set[AttachmentKind]) -> ValidatedFile:
    s = get_settings()
    if not data:
        raise ValidationFailedError("The uploaded file is empty.", code="empty_file")
    fmt = sniff_format(data)
    if fmt is None:
        raise UnsupportedMediaError("Unsupported file type. Allowed: PNG, JPEG, WebP, PDF, DOCX, PPTX.", code="unsupported_file_type")
    kind = AttachmentKind.IMAGE if fmt in ("png", "jpeg", "webp") else AttachmentKind(fmt)
    if kind not in allowed:
        raise UnsupportedMediaError(f"{fmt.upper()} files are not accepted here.", code="unsupported_file_type")
    limit_mb = s.max_image_mb if kind == AttachmentKind.IMAGE else s.max_document_mb
    if len(data) > limit_mb * 1024 * 1024:
        raise PayloadTooLargeError(f"File exceeds the {limit_mb} MB limit.", code="file_too_large")
    name = safe_filename(filename, f"upload{_EXT[fmt]}")
    ext = ("." + name.rsplit(".", 1)[-1].lower()) if "." in name else ""
    if ext and ext not in _ALLOWED_EXTS[fmt]:
        raise UnsupportedMediaError("The file extension does not match its content.", code="extension_mismatch")
    if declared_content_type and declared_content_type.split(";")[0].strip().lower() not in (_MIME[fmt], "application/octet-stream"):
        if not (fmt == "jpeg" and declared_content_type.lower() == "image/jpg"):
            raise UnsupportedMediaError("The declared content type does not match the file.", code="content_type_mismatch")
    w = h = None
    if kind == AttachmentKind.IMAGE:
        w, h = check_image(data)
    elif fmt in ("docx", "pptx"):
        check_zip_safety(data)
    scan_for_malware(data)
    if not ext:
        name += _EXT[fmt]
    return ValidatedFile(fmt=fmt, kind=kind, content_type=_MIME[fmt], extension=_EXT[fmt], size=len(data),
                         sha256=hashlib.sha256(data).hexdigest(), filename=name, width=w, height=h)


def scan_for_malware(data: bytes) -> None:
    """ClamAV (clamd INSTREAM) when CLAMAV_HOST is set; otherwise a no-op. Fails closed if the scanner is configured but down."""
    s = get_settings()
    if not s.clamav_host:
        return
    try:
        with socket.create_connection((s.clamav_host, s.clamav_port), timeout=10) as sock:
            sock.sendall(b"zINSTREAM\0")
            for i in range(0, len(data), 8192):
                chunk = data[i:i + 8192]
                sock.sendall(struct.pack("!I", len(chunk)) + chunk)
            sock.sendall(struct.pack("!I", 0))
            reply = sock.recv(4096).decode(errors="ignore")
    except OSError:
        log.error("clamav unreachable")
        raise ServiceUnavailableError("File scanning is temporarily unavailable. Please try again.", code="scanner_unavailable")
    if "FOUND" in reply:
        raise UnsupportedMediaError("The file was rejected by the malware scanner.", code="malware_detected")
