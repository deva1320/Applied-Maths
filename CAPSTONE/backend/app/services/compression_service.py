"""Orchestration service connecting image validation, FFT engine, evaluation, and storage."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from io import StringIO
import json
import platform
import time
from typing import Dict, List

import fastapi
import numpy as np
import PIL

from app.algorithms.fourier import (
    run_fourier_compression,
    validate_retention_percentage,
)
from app.core.config import settings
from app.core.exceptions import ValidationParameterError
from app.evaluation.metrics import evaluate_compression
from app.schemas.compression import (
    CompressionResponse,
    CompressionStatsSchema,
    ExperimentResponse,
    ExperimentUrlsSchema,
    InputMetadataSchema,
    ParsevalMetricsSchema,
    QualityMetricsSchema,
    ResultUrlsSchema,
    TimingMetricsSchema,
)
from app.services.image_io import DecodedImageData, decode_and_validate_image
from app.services.storage_service import TemporaryResultStore, result_store
from app.visualization.renderers import (
    array_to_display_png_bytes,
    render_mask_png_bytes,
    render_spectrum_png_bytes,
)


def get_software_versions() -> Dict[str, str]:
    """Return runtime library versions without exposing local paths."""
    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pillow": PIL.__version__,
        "fastapi": fastapi.__version__,
    }


def _format_psnr_display(psnr_db: float, is_infinite: bool) -> str:
    if is_infinite:
        return "∞ (Lossless)"
    return f"{psnr_db:.2f} dB"


def _process_decoded_image(
    decoded: DecodedImageData,
    retention_pct: float,
    *,
    store: TemporaryResultStore,
    original_png_bytes: bytes | None = None,
) -> CompressionResponse:
    """Execute compression, evaluation, rendering, and storage for one retention value."""
    try:
        validated_retention = validate_retention_percentage(retention_pct)
    except ValueError as exc:
        raise ValidationParameterError(str(exc)) from exc

    # Measure total processing time continuously over all mathematical & evaluation stages
    t_total_start = time.perf_counter()

    comp_res = run_fourier_compression(
        decoded.array,
        validated_retention,
        processing_mode=decoded.processing_mode,
    )

    t_eval_start = time.perf_counter()
    eval_res = evaluate_compression(
        original=comp_res.original_array,
        reconstructed_real=comp_res.reconstructed_real,
        spectrum_unshifted=comp_res.spectrum_unshifted,
        mask_shifted_vis_or_unshifted=comp_res.mask_shifted_vis,
        total_coefficients=comp_res.total_coefficients,
        retained_coefficients=comp_res.retained_coefficients,
        mask_is_shifted=True,
        rel_tol=settings.parseval_rel_tol,
        abs_tol=settings.parseval_abs_tol,
    )
    evaluation_time_ms = (time.perf_counter() - t_eval_start) * 1000.0
    total_processing_time_ms = (time.perf_counter() - t_total_start) * 1000.0

    # Render display outputs AFTER evaluation so clipping/uint8 never alters MSE/PSNR
    orig_png = (
        original_png_bytes
        if original_png_bytes is not None
        else array_to_display_png_bytes(comp_res.original_array)
    )
    recon_png = array_to_display_png_bytes(comp_res.reconstructed_real)
    spectrum_png = render_spectrum_png_bytes(comp_res.spectrum_shifted_vis)
    mask_png = render_mask_png_bytes(comp_res.mask_shifted_vis)

    result_id = store.new_id()
    timestamp = datetime.now(timezone.utc).isoformat()

    response = CompressionResponse(
        result_id=result_id,
        timestamp=timestamp,
        software_versions=get_software_versions(),
        input_metadata=InputMetadataSchema(
            filename=decoded.filename,
            detected_format=decoded.detected_format,
            original_mode=decoded.original_mode,
            processing_mode=decoded.processing_mode,
            width=decoded.width,
            height=decoded.height,
            channels_processed=decoded.channels_processed,
            file_size_bytes=decoded.file_size_bytes,
        ),
        compression=CompressionStatsSchema(
            requested_retention_pct=comp_res.requested_retention_pct,
            actual_retention_pct=eval_res.actual_retention_pct,
            total_coefficients=comp_res.total_coefficients,
            retained_coefficients=comp_res.retained_coefficients,
            coefficient_reduction_ratio=eval_res.coefficient_reduction_ratio,
            coefficient_reduction_pct=eval_res.coefficient_reduction_pct,
            energy_retention_pct=eval_res.energy_retention_pct,
            retained_spectral_energy=eval_res.retained_spectral_energy,
        ),
        quality=QualityMetricsSchema(
            mse=eval_res.mse,
            psnr_db=None if eval_res.psnr_is_infinite else eval_res.psnr_db,
            psnr_is_infinite=eval_res.psnr_is_infinite,
            psnr_display=_format_psnr_display(
                eval_res.psnr_db, eval_res.psnr_is_infinite
            ),
            max_imag_residual=comp_res.max_imag_residual,
        ),
        parseval=ParsevalMetricsSchema(
            spatial_energy=eval_res.spatial_energy,
            frequency_energy_unnormalized=eval_res.frequency_energy_unnormalized,
            frequency_energy_normalized=eval_res.frequency_energy_normalized,
            absolute_error=eval_res.parseval_abs_error,
            relative_error=eval_res.parseval_rel_error,
            tolerance_rel=eval_res.parseval_rel_tol,
            tolerance_abs=eval_res.parseval_abs_tol,
            passed=eval_res.parseval_passed,
        ),
        timings=TimingMetricsSchema(
            fft_time_ms=comp_res.fft_time_ms,
            selection_time_ms=comp_res.selection_time_ms,
            ifft_time_ms=comp_res.ifft_time_ms,
            evaluation_time_ms=evaluation_time_ms,
            total_processing_time_ms=total_processing_time_ms,
        ),
        urls=ResultUrlsSchema(
            result=f"/api/results/{result_id}",
            original_image=f"/api/results/{result_id}/original",
            reconstructed_image=f"/api/results/{result_id}/image",
            spectrum_image=f"/api/results/{result_id}/spectrum",
            mask_image=f"/api/results/{result_id}/mask",
            download_json=f"/api/results/{result_id}/download?format=json",
            download_csv=f"/api/results/{result_id}/download?format=csv",
        ),
    )

    store.save_result(
        result_id,
        response,
        original_png=orig_png,
        reconstructed_png=recon_png,
        spectrum_png=spectrum_png,
        mask_png=mask_png,
    )
    return response


def compress_uploaded_image(
    raw_bytes: bytes,
    *,
    filename: str | None,
    retention_pct: float,
    processing_mode: str = "grayscale",
    store: TemporaryResultStore = result_store,
) -> CompressionResponse:
    """Validate uploaded image bytes and run a single compression pass."""
    try:
        validate_retention_percentage(retention_pct)
    except ValueError as exc:
        raise ValidationParameterError(str(exc)) from exc

    decoded = decode_and_validate_image(
        raw_bytes,
        filename=filename,
        processing_mode=processing_mode,
    )
    return _process_decoded_image(decoded, retention_pct, store=store)


def parse_retention_list(raw_retentions: str) -> List[float]:
    """Parse JSON array or comma-separated list of retention percentages."""
    raw = raw_retentions.strip()
    if not raw:
        raise ValidationParameterError("At least one retention percentage must be provided.")

    parsed_values: List[float] = []
    if raw.startswith("["):
        try:
            loaded = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValidationParameterError(
                "Invalid JSON format for retention_percentages."
            ) from exc
        if not isinstance(loaded, list):
            raise ValidationParameterError("retention_percentages JSON must be an array.")
        items = loaded
    else:
        items = [part.strip() for part in raw.split(",") if part.strip()]

    if not items:
        raise ValidationParameterError("At least one retention percentage must be provided.")
    if len(items) > 20:
        raise ValidationParameterError(
            "A maximum of 20 retention percentages is allowed per experiment."
        )

    for item in items:
        try:
            val = float(item)
            validate_retention_percentage(val)
        except (TypeError, ValueError) as exc:
            raise ValidationParameterError(
                f"Invalid retention percentage '{item}': must be a finite number in (0, 100]."
            ) from exc
        if val not in parsed_values:
            parsed_values.append(val)

    parsed_values.sort()
    return parsed_values


def run_compression_experiment(
    raw_bytes: bytes,
    *,
    filename: str | None,
    retention_percentages_raw: str,
    processing_mode: str = "grayscale",
    store: TemporaryResultStore = result_store,
) -> ExperimentResponse:
    """Run comparable compression passes over multiple retention percentages on one image."""
    retentions = parse_retention_list(retention_percentages_raw)
    decoded = decode_and_validate_image(
        raw_bytes,
        filename=filename,
        processing_mode=processing_mode,
    )
    original_png = array_to_display_png_bytes(decoded.array)

    results = [
        _process_decoded_image(
            decoded,
            r,
            store=store,
            original_png_bytes=original_png,
        )
        for r in retentions
    ]

    experiment_id = store.new_id()
    experiment = ExperimentResponse(
        experiment_id=experiment_id,
        timestamp=datetime.now(timezone.utc).isoformat(),
        software_versions=get_software_versions(),
        input_metadata=results[0].input_metadata,
        requested_retentions=retentions,
        results=results,
        urls=ExperimentUrlsSchema(
            download_json=f"/api/experiments/{experiment_id}/download?format=json",
            download_csv=f"/api/experiments/{experiment_id}/download?format=csv",
        ),
    )
    store.save_experiment(experiment)
    return experiment


def format_results_csv(results: List[CompressionResponse]) -> str:
    """Serialize one or more compression results to a clean CSV report without local paths."""
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "result_id",
            "timestamp",
            "filename",
            "detected_format",
            "processing_mode",
            "width",
            "height",
            "channels_processed",
            "file_size_bytes",
            "requested_retention_pct",
            "actual_retention_pct",
            "total_coefficients",
            "retained_coefficients",
            "coefficient_reduction_ratio",
            "coefficient_reduction_pct",
            "energy_retention_pct",
            "mse",
            "psnr_db",
            "psnr_is_infinite",
            "max_imag_residual",
            "spatial_energy",
            "frequency_energy_unnormalized",
            "frequency_energy_normalized",
            "parseval_abs_error",
            "parseval_rel_error",
            "parseval_passed",
            "fft_time_ms",
            "selection_time_ms",
            "ifft_time_ms",
            "evaluation_time_ms",
            "total_processing_time_ms",
            "python_version",
            "numpy_version",
            "pillow_version",
        ]
    )
    for res in results:
        writer.writerow(
            [
                res.result_id,
                res.timestamp,
                res.input_metadata.filename,
                res.input_metadata.detected_format,
                res.input_metadata.processing_mode,
                res.input_metadata.width,
                res.input_metadata.height,
                res.input_metadata.channels_processed,
                res.input_metadata.file_size_bytes,
                res.compression.requested_retention_pct,
                res.compression.actual_retention_pct,
                res.compression.total_coefficients,
                res.compression.retained_coefficients,
                res.compression.coefficient_reduction_ratio,
                res.compression.coefficient_reduction_pct,
                res.compression.energy_retention_pct,
                res.quality.mse,
                "inf" if res.quality.psnr_is_infinite else res.quality.psnr_db,
                res.quality.psnr_is_infinite,
                res.quality.max_imag_residual,
                res.parseval.spatial_energy,
                res.parseval.frequency_energy_unnormalized,
                res.parseval.frequency_energy_normalized,
                res.parseval.absolute_error,
                res.parseval.relative_error,
                res.parseval.passed,
                res.timings.fft_time_ms,
                res.timings.selection_time_ms,
                res.timings.ifft_time_ms,
                res.timings.evaluation_time_ms,
                res.timings.total_processing_time_ms,
                res.software_versions.get("python", ""),
                res.software_versions.get("numpy", ""),
                res.software_versions.get("pillow", ""),
            ]
        )
    return buf.getvalue()

