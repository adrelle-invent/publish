from io import BytesIO

import pytest
from fastapi import HTTPException
from PIL import Image

from publish.media.service import MAX_SIZE, normalize


def image_bytes(fmt: str) -> bytes:
    out = BytesIO()
    Image.new("RGB", (24, 16), "blue").save(out, fmt)
    return out.getvalue()


@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
def test_normalize(fmt: str) -> None:
    result, data = normalize(image_bytes(fmt) + b"trailer")
    assert data["width"] == 24 and data["height"] == 16
    assert b"trailer" not in result


def test_invalid_upload() -> None:
    for data in [b"not an image", image_bytes("GIF"), bytes(MAX_SIZE + 1)]:
        with pytest.raises(HTTPException):
            normalize(data)
