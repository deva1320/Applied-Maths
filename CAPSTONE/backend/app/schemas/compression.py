"""Pydantic schemas for API requests, responses, and structured errors."""

from __future__ import annotations

from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    version: str
    python_version: str
    numpy_version: str
    pillow_version: str
    fastapi_version: str
    max_upload_size_bytes: int
    max_image_dimension: int


class InputMetadataSchema(BaseModel):
    filename: str
    detected_format: str
    original_mode: str
    processing_mode: str
    width: int
    height: int
    channels_processed: int
    file_size_bytes: int


class CompressionStatsSchema(BaseModel):
    requested_retention_pct: float
    actual_retention_pct: float
    total_coefficients: int
    retained_coefficients: int
    coefficient_reduction_ratio: float
    coefficient_reduction_pct: float
    energy_retention_pct: float
    retained_spectral_energy: float


class QualityMetricsSchema(BaseModel):
    mse: float
    psnr_db: Optional[float] = Field(
        default=None,
        description="Peak Signal-to-Noise Ratio in dB; null when MSE == 0 (lossless).",
    )
    psnr_is_infinite: bool
    psnr_display: str
    max_imag_residual: float


class ParsevalMetricsSchema(BaseModel):
    spatial_energy: float
    frequency_energy_unnormalized: float
    frequency_energy_normalized: float
    absolute_error: float
    relative_error: float
    tolerance_rel: float
    tolerance_abs: float
    passed: bool


class TimingMetricsSchema(BaseModel):
    fft_time_ms: float
    selection_time_ms: float
    ifft_time_ms: float
    evaluation_time_ms: float
    total_processing_time_ms: float


class ResultUrlsSchema(BaseModel):
    result: str
    original_image: str
    reconstructed_image: str
    spectrum_image: str
    mask_image: str
    download_json: str
    download_csv: str


class CompressionResponse(BaseModel):
    result_id: str
    timestamp: str
    software_versions: Dict[str, str]
    input_metadata: InputMetadataSchema
    compression: CompressionStatsSchema
    quality: QualityMetricsSchema
    parseval: ParsevalMetricsSchema
    timings: TimingMetricsSchema
    urls: ResultUrlsSchema


class ExperimentUrlsSchema(BaseModel):
    download_json: str
    download_csv: str


class ExperimentResponse(BaseModel):
    experiment_id: str
    timestamp: str
    software_versions: Dict[str, str]
    input_metadata: InputMetadataSchema
    requested_retentions: List[float]
    results: List[CompressionResponse]
    urls: ExperimentUrlsSchema


class ErrorDetailSchema(BaseModel):
    code: str
    message: str

