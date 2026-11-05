"""Upload handling: quarantine -> validate signature, size, decoded pixels -> sanitized derivative (EXIF removed)."""
from __future__ import annotations

import hashlib
import io
import os
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from ..config import get_settings

SIGNATURES = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}
MAX_PIXELS = 40_000_000  # decompression-bomb guard


class UploadRejected(ValueError):
    pass


@dataclass
class StoredImage:
    checksum: str
    mime: str
    size: int
    width: int
    height: int
    path: str


def sniff(head: bytes) -> str | None:
    if head[:4] == b"\x89PNG":
        return "PNG"
    if head[:3] == b"\xff\xd8\xff":
        return "JPEG"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "WEBP"
    return None


def malware_scan(path: Path) -> bool:
    """Hook for ClamAV or a cloud scanner. Returns True when clean. Replace in production."""
    return True


def store_upload(raw: bytes, tenant_id: str) -> StoredImage:
    s = get_settings()
    if len(raw) > s.max_upload_mb * 1024 * 1024:
        raise UploadRejected(f"File is larger than {s.max_upload_mb} MB")
    kind = sniff(raw[:16])
    if not kind:
        raise UploadRejected("Not a PNG, JPEG or WebP file")
    checksum = hashlib.sha256(raw).hexdigest()  # computed on original bytes, used for duplicates + idempotency

    root = Path(s.storage_dir)
    q = root / "quarantine" / tenant_id
    q.mkdir(parents=True, exist_ok=True)
    qpath = q / f"{checksum}.bin"
    qpath.write_bytes(raw)
    try:
        if not malware_scan(qpath):
            raise UploadRejected("File failed the malware scan")
        Image.MAX_IMAGE_PIXELS = MAX_PIXELS
        try:
            with Image.open(io.BytesIO(raw)) as im:
                im.verify()
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                w, h = im.size
                # Sanitized derivative: pixels only, no EXIF/GPS metadata.
                # Pillow writes metadata only when passed explicitly at save time, so a fresh save drops it.
                clean = im.convert("RGBA" if ("A" in im.getbands() or im.mode == "P") and kind == "PNG" else "RGB")
                out_dir = root / "assets" / tenant_id
                out_dir.mkdir(parents=True, exist_ok=True)
                ext = "png" if kind == "PNG" else "jpg"
                out = out_dir / f"{checksum}.{ext}"
                if ext == "jpg":
                    clean.convert("RGB").save(out, "JPEG", quality=95)
                else:
                    clean.save(out, "PNG")
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as e:
            raise UploadRejected(f"Pixels could not be decoded: {e}") from e
    finally:
        try:
            os.remove(qpath)
        except OSError:
            pass
    return StoredImage(checksum=checksum, mime=SIGNATURES[kind], size=len(raw), width=w, height=h, path=str(out))
