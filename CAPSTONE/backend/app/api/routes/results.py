"""Result retrieval, visualization PNGs, and downloadable JSON/CSV report routes."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.core.exceptions import ValidationParameterError
from app.schemas.compression import CompressionResponse
from app.services.compression_service import format_results_csv
from app.services.storage_service import result_store


router = APIRouter(tags=["results"])


def _safe_stem(filename: str) -> str:
    stem = Path(filename).stem or "image"
    return "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in stem)


@router.get("/results/{result_id}", response_model=CompressionResponse)
async def get_result_metadata(result_id: str) -> CompressionResponse:
    """Retrieve stored metrics and metadata for a temporary compression result."""
    return result_store.get_result(result_id)


@router.get("/results/{result_id}/original")
async def get_original_image(result_id: str) -> Response:
    """Retrieve the processed-domain original image as PNG."""
    data = result_store.get_artifact_bytes(result_id, "original.png")
    return Response(content=data, media_type="image/png")


@router.get("/results/{result_id}/image")
async def get_reconstructed_image(
    result_id: str,
    download: bool = Query(False, description="Set true to force attachment download"),
) -> Response:
    """Retrieve the inverse-FFT reconstructed image as PNG."""
    meta = result_store.get_result(result_id)
    data = result_store.get_artifact_bytes(result_id, "reconstructed.png")
    stem = _safe_stem(meta.input_metadata.filename)
    ret_tag = f"{meta.compression.requested_retention_pct:g}".replace(".", "_")
    disposition = "attachment" if download else "inline"
    headers = {
        "Content-Disposition": f'{disposition}; filename="{stem}_fft_r{ret_tag}.png"'
    }
    return Response(content=data, media_type="image/png", headers=headers)


@router.get("/results/{result_id}/spectrum")
async def get_spectrum_image(result_id: str) -> Response:
    """Retrieve the centered log-magnitude spectrum visualization as PNG."""
    data = result_store.get_artifact_bytes(result_id, "spectrum.png")
    return Response(content=data, media_type="image/png")


@router.get("/results/{result_id}/mask")
async def get_mask_image(result_id: str) -> Response:
    """Retrieve the centered binary retained-coefficient mask visualization as PNG."""
    data = result_store.get_artifact_bytes(result_id, "mask.png")
    return Response(content=data, media_type="image/png")


@router.get("/results/{result_id}/download")
async def download_single_report(
    result_id: str,
    format: str = Query("json", description="Report format: 'json' or 'csv'"),
) -> Response:
    """Download a single compression experiment report as JSON or CSV."""
    fmt = format.lower().strip()
    result = result_store.get_result(result_id)
    stem = _safe_stem(result.input_metadata.filename)

    if fmt == "json":
        payload = json.dumps(result.model_dump(mode="json"), indent=2)
        return Response(
            content=payload,
            media_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{stem}_fourier_report.json"'
            },
        )
    if fmt == "csv":
        csv_text = format_results_csv([result])
        return Response(
            content=csv_text,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{stem}_fourier_report.csv"'
            },
        )
    raise ValidationParameterError("Invalid report format. Expected 'json' or 'csv'.")


@router.get("/experiments/{experiment_id}/download")
async def download_experiment_report(
    experiment_id: str,
    format: str = Query("json", description="Report format: 'json' or 'csv'"),
) -> Response:
    """Download a multi-retention experiment report as JSON or CSV."""
    fmt = format.lower().strip()
    experiment = result_store.get_experiment(experiment_id)
    stem = _safe_stem(experiment.input_metadata.filename)

    if fmt == "json":
        payload = json.dumps(experiment.model_dump(mode="json"), indent=2)
        return Response(
            content=payload,
            media_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{stem}_experiment_report.json"'
            },
        )
    if fmt == "csv":
        csv_text = format_results_csv(experiment.results)
        return Response(
            content=csv_text,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{stem}_experiment_report.csv"'
            },
        )
    raise ValidationParameterError("Invalid report format. Expected 'json' or 'csv'.")

