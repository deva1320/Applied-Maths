"""Mathematical quality evaluation, Parseval's identity verification, and ratio metrics."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Tuple

import numpy as np


MAX_PIXEL_INTENSITY: float = 255.0


@dataclass(frozen=True)
class ParsevalResult:
    """Independent spatial vs normalized frequency energy comparison."""

    spatial_energy: float
    frequency_energy_unnormalized: float
    frequency_energy_normalized: float
    absolute_error: float
    relative_error: float
    tolerance_rel: float
    tolerance_abs: float
    passed: bool


@dataclass(frozen=True)
class CompressionEvaluation:
    """Complete mathematical evaluation metrics for a Fourier compression run."""

    mse: float
    psnr_db: float
    psnr_is_infinite: bool
    spatial_energy: float
    frequency_energy_unnormalized: float
    frequency_energy_normalized: float
    parseval_abs_error: float
    parseval_rel_error: float
    parseval_passed: bool
    parseval_rel_tol: float
    parseval_abs_tol: float
    retained_spectral_energy: float
    energy_retention_pct: float
    coefficient_reduction_ratio: float
    coefficient_reduction_pct: float
    actual_retention_pct: float


def validate_spatial_pair(original: np.ndarray, reconstructed: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Ensure original and reconstructed arrays share shape, size > 0, and finite values."""
    orig = np.asarray(original, dtype=np.float64)
    recon = np.asarray(reconstructed, dtype=np.float64)
    if orig.shape != recon.shape:
        raise ValueError(
            f"Shape mismatch between original {orig.shape} and reconstructed {recon.shape}."
        )
    if orig.size == 0:
        raise ValueError("Cannot evaluate metrics on empty arrays.")
    if not np.all(np.isfinite(orig)) or not np.all(np.isfinite(recon)):
        raise ValueError("Metric inputs must contain only finite values.")
    return orig, recon


def compute_mse(original: np.ndarray, reconstructed: np.ndarray) -> float:
    """
    Compute Mean Squared Error:
        MSE = (1 / N_elements) * sum((I - R)^2)
    on float64 arrays using a consistent [0, 255] intensity scale.
    """
    orig, recon = validate_spatial_pair(original, reconstructed)
    diff = orig - recon
    return float(np.mean(diff * diff))


def compute_psnr(mse: float, max_intensity: float = MAX_PIXEL_INTENSITY) -> float:
    """
    Compute Peak Signal-to-Noise Ratio in dB:
        PSNR = 10 * log10(MAX_I^2 / MSE)

    Returns math.inf explicitly when MSE == 0.0 (lossless reconstruction).
    """
    if not math.isfinite(mse) or mse < 0.0:
        raise ValueError(f"MSE must be finite and non-negative, got {mse}.")
    if not math.isfinite(max_intensity) or max_intensity <= 0.0:
        raise ValueError(f"max_intensity must be positive and finite, got {max_intensity}.")
    if mse == 0.0:
        return math.inf
    return float(10.0 * math.log10((max_intensity ** 2) / mse))


def compute_parseval_check(
    spatial: np.ndarray,
    spectrum_unshifted: np.ndarray,
    *,
    rel_tol: float = 1e-10,
    abs_tol: float = 1e-8,
) -> ParsevalResult:
    """
    Verify Parseval's identity for NumPy's unnormalized forward 2D FFT:
        sum(|image|^2) == sum(|fft2(image)|^2) / (M * N)

    For 3D RGB arrays (M, N, C), sums spatial and normalized per-channel frequency energies
    independently across all channels.
    """
    sp = np.asarray(spatial, dtype=np.float64)
    spec = np.asarray(spectrum_unshifted, dtype=np.complex128)
    if sp.shape != spec.shape:
        raise ValueError(
            f"Spatial shape {sp.shape} does not match spectrum shape {spec.shape}."
        )
    if sp.ndim not in (2, 3) or sp.size == 0:
        raise ValueError(f"Invalid spatial dimensions {sp.shape} for Parseval check.")
    if not np.all(np.isfinite(sp)) or not np.all(np.isfinite(spec)):
        raise ValueError("Parseval inputs must contain only finite values.")

    rows, cols = sp.shape[0], sp.shape[1]
    mn = float(rows * cols)

    spatial_energy = float(np.sum(np.abs(sp) ** 2))
    frequency_energy_unnormalized = float(np.sum(np.abs(spec) ** 2))
    frequency_energy_normalized = frequency_energy_unnormalized / mn

    abs_error = abs(spatial_energy - frequency_energy_normalized)
    if spatial_energy > 0.0:
        rel_error = abs_error / spatial_energy
        passed = rel_error <= rel_tol
    else:
        rel_error = 0.0 if frequency_energy_normalized == 0.0 else math.inf
        passed = abs_error <= abs_tol

    return ParsevalResult(
        spatial_energy=spatial_energy,
        frequency_energy_unnormalized=frequency_energy_unnormalized,
        frequency_energy_normalized=frequency_energy_normalized,
        absolute_error=abs_error,
        relative_error=rel_error,
        tolerance_rel=rel_tol,
        tolerance_abs=abs_tol,
        passed=passed,
    )


def compute_compression_ratios(
    total_coefficients: int,
    retained_coefficients: int,
) -> Tuple[float, float, float]:
    """
    Compute:
        - actual_retention_pct = 100 * retained / total
        - coefficient_reduction_ratio = total / retained
        - coefficient_reduction_pct = 100 * (1 - retained / total)
    """
    if total_coefficients <= 0:
        raise ValueError(f"total_coefficients must be > 0, got {total_coefficients}.")
    if retained_coefficients <= 0 or retained_coefficients > total_coefficients:
        raise ValueError(
            f"retained_coefficients must be in [1, {total_coefficients}], got {retained_coefficients}."
        )
    actual_retention_pct = 100.0 * (retained_coefficients / total_coefficients)
    reduction_ratio = total_coefficients / retained_coefficients
    reduction_pct = 100.0 * (1.0 - (retained_coefficients / total_coefficients))
    return actual_retention_pct, reduction_ratio, reduction_pct


def evaluate_compression(
    original: np.ndarray,
    reconstructed_real: np.ndarray,
    spectrum_unshifted: np.ndarray,
    mask_shifted_vis_or_unshifted: np.ndarray,
    total_coefficients: int,
    retained_coefficients: int,
    *,
    mask_is_shifted: bool = False,
    rel_tol: float = 1e-10,
    abs_tol: float = 1e-8,
) -> CompressionEvaluation:
    """Compute all image-quality, Parseval, energy-retention, and coefficient-reduction metrics."""
    mse = compute_mse(original, reconstructed_real)
    psnr_db = compute_psnr(mse, MAX_PIXEL_INTENSITY)
    parseval = compute_parseval_check(
        original, spectrum_unshifted, rel_tol=rel_tol, abs_tol=abs_tol
    )

    # Compute retained spectral energy directly via Parseval's relation on the
    # reconstructed spatial signal (equivalently sum(|F_retained|^2)/(M*N)), which
    # works identically for both single-channel and multi-channel reconstructions.
    rows, cols = original.shape[0], original.shape[1]
    mn = float(rows * cols)
    if spectrum_unshifted.ndim == 2:
        mask_unshifted = (
            np.fft.ifftshift(mask_shifted_vis_or_unshifted)
            if mask_is_shifted
            else mask_shifted_vis_or_unshifted
        )
        retained_spec = spectrum_unshifted * mask_unshifted
        retained_spectral_energy = float(np.sum(np.abs(retained_spec) ** 2)) / mn
    else:
        # For RGB, sum(|recon|^2) == sum_c sum(|F_c_retained|^2)/(M*N) by linearity/Parseval
        retained_spectral_energy = float(np.sum(np.abs(reconstructed_real) ** 2))

    if parseval.frequency_energy_normalized > 0.0:
        energy_retention_pct = min(
            100.0,
            100.0 * (retained_spectral_energy / parseval.frequency_energy_normalized),
        )
    else:
        energy_retention_pct = 100.0

    actual_ret_pct, red_ratio, red_pct = compute_compression_ratios(
        total_coefficients, retained_coefficients
    )

    return CompressionEvaluation(
        mse=mse,
        psnr_db=psnr_db,
        psnr_is_infinite=math.isinf(psnr_db),
        spatial_energy=parseval.spatial_energy,
        frequency_energy_unnormalized=parseval.frequency_energy_unnormalized,
        frequency_energy_normalized=parseval.frequency_energy_normalized,
        parseval_abs_error=parseval.absolute_error,
        parseval_rel_error=parseval.relative_error,
        parseval_passed=parseval.passed,
        parseval_rel_tol=parseval.tolerance_rel,
        parseval_abs_tol=parseval.tolerance_abs,
        retained_spectral_energy=retained_spectral_energy,
        energy_retention_pct=energy_retention_pct,
        coefficient_reduction_ratio=red_ratio,
        coefficient_reduction_pct=red_pct,
        actual_retention_pct=actual_ret_pct,
    )

