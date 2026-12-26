from io import BytesIO

from fastapi import HTTPException
from firebase_admin import storage
from google.cloud.storage.retry import DEFAULT_RETRY
from PIL import Image, ImageOps

MAX_SIZE = 8 * 1024 * 1024


def normalize(raw: bytes) -> tuple[bytes, dict]:
    if len(raw) > MAX_SIZE:
        raise HTTPException(413, "Image exceeds 8 MiB")
    try:
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as source:
            fmt = source.format
            if source.width * source.height > 25000000 or getattr(
                source, "is_animated", False
            ):
                raise HTTPException(422, "Use a still image up to 25 megapixels")
            source.load()
            image = ImageOps.exif_transpose(source).convert(
                "RGBA" if fmt == "PNG" else "RGB"
            )
            image.info.clear()
            output = BytesIO()
            image.save(output, format=fmt, quality=92)
    except (Image.DecompressionBombError, ValueError, OSError, SyntaxError):
        raise HTTPException(422, "Invalid JPEG or PNG") from None
    if output.tell() > MAX_SIZE:
        raise HTTPException(413, "Processed image exceeds 8 MiB")
    return output.getvalue(), {
        "width": image.width,
        "height": image.height,
        "content_type": ("image/png" if fmt == "PNG" else "image/jpeg"),
        "size_bytes": output.tell(),
    }


def download(data: dict) -> bytes:
    return (
        storage.bucket()
        .blob(data["storage_path"])
        .download_as_bytes(timeout=10, retry=DEFAULT_RETRY.with_timeout(5))
    )
