"""Mathematical quality evaluation and Parseval verification package."""

from .metrics import (
    MAX_PIXEL_INTENSITY,
    CompressionEvaluation,
    ParsevalResult,
    compute_compression_ratios,
    compute_mse,
    compute_parseval_check,
    compute_psnr,
    evaluate_compression,
    validate_spatial_pair,
)

__all__ = [
    "MAX_PIXEL_INTENSITY",
    "CompressionEvaluation",
    "ParsevalResult",
    "compute_compression_ratios",
    "compute_mse",
    "compute_parseval_check",
    "compute_psnr",
    "evaluate_compression",
    "validate_spatial_pair",
]

