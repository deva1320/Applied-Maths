"""Secure image upload decoding, validation, and preprocessing."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
import re

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.exceptions import InvalidImageError, PayloadTooLargeError


ALLOWED_PIL_FORMATS = {"PNG", "JPEG"}


@dataclass(frozen=True)
class DecodedImageData:
    """Validated decoded image array and metadata."""

    filename: str
    detected_format: str
    original_mode: str
    processing_mode: str
    width: int
    height: int
    channels_processed: int
    file_size_bytes: int
    array: np.ndarray


def sanitize_filename(raw_filename: str | None) -> str:
    """Extract safe basename without any directory components."""
    if not raw_filename:
        return "uploaded_image"
    name = Path(raw_filename).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", name).strip("._")
    return cleaned or "uploaded_image"


def decode_and_validate_image(
    raw_bytes: bytes,
    *,
    filename: str | None = None,
    processing_mode: str = "grayscale",
    max_upload_size_bytes: int | None = None,
    max_image_dimension: int | None = None,
) -> DecodedImageData:
    """
    Validate raw uploaded bytes by inspecting actual decoded image headers/pixels,
    enforcing size/dimension limits, and converting to float64 in [0, 255].
    """
    if processing_mode not in ("grayscale", "rgb"):
        raise InvalidImageError(
            f"Unsupported processing mode '{processing_mode}'. Expected 'grayscale' or 'rgb'.",
            code="invalid_processing_mode",
            status_code=422,
        )

    size_limit = max_upload_size_bytes or settings.max_upload_size_bytes
    dim_limit = max_image_dimension or settings.max_image_dimension

    file_size = len(raw_bytes)
    if file_size == 0:
        raise InvalidImageError("Uploaded file is empty.", code="empty_file")
    if file_size > size_limit:
        raise PayloadTooLargeError(
            f"Uploaded file size ({file_size:,} bytes) exceeds the maximum allowed "
            f"limit of {size_limit:,} bytes."
        )

    # Guard against decompression bombs in Pillow
    previous_max_pixels = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = dim_limit * dim_limit * 2

    try:
        try:
            with Image.open(BytesIO(raw_bytes)) as probe_img:
                detected_format = probe_img.format
                if detected_format not in ALLOWED_PIL_FORMATS:
                    raise InvalidImageError(
                        f"Unsupported image format '{detected_format or 'unknown'}'. "
                        "Only valid PNG, JPG, and JPEG images are accepted.",
                        code="unsupported_format",
                    )
                probe_img.verify()
        except InvalidImageError:
            raise
        except Image.DecompressionBombError as exc:
            raise PayloadTooLargeError(
                "Image pixel count exceeds safe decompression limits."
            ) from exc
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
            raise InvalidImageError(
                "Uploaded file could not be decoded as a valid PNG or JPEG image."
            ) from exc

        try:
            with Image.open(BytesIO(raw_bytes)) as img:
                img = ImageOps.exif_transpose(img)
                img.load()
                original_mode = img.mode
                width, height = img.size

                if width < 1 or height < 1:
                    raise InvalidImageError("Image dimensions must be positive.")
                if width > dim_limit or height > dim_limit:
                    raise PayloadTooLargeError(
                        f"Image dimensions ({width}x{height}) exceed the maximum allowed "
                        f"dimension of {dim_limit}px."
                    )

                if processing_mode == "grayscale":
                    converted = img.convert("L")
                    arr = np.asarray(converted, dtype=np.float64)
                    channels = 1
                else:
                    converted = img.convert("RGB")
                    arr = np.asarray(converted, dtype=np.float64)
                    channels = 3
        except (InvalidImageError, PayloadTooLargeError):
            raise
        except Image.DecompressionBombError as exc:
            raise PayloadTooLargeError(
                "Image pixel count exceeds safe decompression limits."
            ) from exc
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
            raise InvalidImageError(
                "Uploaded image data appears corrupted or truncated."
            ) from exc
    finally:
        Image.MAX_IMAGE_PIXELS = previous_max_pixels

    if not np.all(np.isfinite(arr)):
        raise InvalidImageError("Decoded image contains non-finite pixel values.")

    return DecodedImageData(
        filename=sanitize_filename(filename),
        detected_format=detected_format,
        original_mode=original_mode,
        processing_mode=processing_mode,
        width=width,
        height=height,
        channels_processed=channels,
        file_size_bytes=file_size,
        array=arr,
    )

