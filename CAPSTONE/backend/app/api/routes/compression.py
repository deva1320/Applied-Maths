"""Compression and multi-retention experiment endpoints."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, UploadFile

from app.core.config import settings
from app.core.exceptions import PayloadTooLargeError
from app.schemas.compression import CompressionResponse, ExperimentResponse
from app.services.compression_service import (
    compress_uploaded_image,
    run_compression_experiment,
)


router = APIRouter(tags=["compression"])


async def _read_bounded_upload(upload: UploadFile) -> bytes:
    """Read uploaded file up to max_upload_size_bytes + 1 to reject oversized payloads early."""
    limit = settings.max_upload_size_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise PayloadTooLargeError(
                f"Uploaded file exceeds the maximum allowed size of {limit:,} bytes."
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/compress", response_model=CompressionResponse)
async def compress_image_endpoint(
    file: UploadFile = File(..., description="PNG, JPG, or JPEG image file"),
    retention_pct: float = Form(
        ..., description="Percentage of Fourier coefficients to retain in (0, 100]"
    ),
    processing_mode: str = Form(
        "grayscale",
        description="Processing mode: 'grayscale' (default core methodology) or 'rgb'",
    ),
) -> CompressionResponse:
    """Run 2D FFT compression and mathematical evaluation on one uploaded image."""
    raw_bytes = await _read_bounded_upload(file)
    return compress_uploaded_image(
        raw_bytes,
        filename=file.filename,
        retention_pct=retention_pct,
        processing_mode=processing_mode,
    )


@router.post("/experiment", response_model=ExperimentResponse)
async def run_experiment_endpoint(
    file: UploadFile = File(..., description="PNG, JPG, or JPEG image file"),
    retention_percentages: str = Form(
        "1,5,10,20,40,60,80,100",
        description="Comma-separated or JSON array of retention percentages in (0, 100]",
    ),
    processing_mode: str = Form(
        "grayscale",
        description="Processing mode: 'grayscale' (default) or 'rgb'",
    ),
) -> ExperimentResponse:
    """Run comparable 2D FFT compression across multiple retention levels on one image."""
    raw_bytes = await _read_bounded_upload(file)
    return run_compression_experiment(
        raw_bytes,
        filename=file.filename,
        retention_percentages_raw=retention_percentages,
        processing_mode=processing_mode,
    )

