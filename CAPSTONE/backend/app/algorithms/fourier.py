"""Core 2D Fourier Transform compression engine with conjugate-symmetric retention."""

from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Tuple

import numpy as np


@dataclass(frozen=True)
class FourierChannelResult:
    """Outputs of a single-channel 2D FFT compression pass."""

    spectrum_unshifted: np.ndarray
    spectrum_shifted: np.ndarray
    mask_unshifted: np.ndarray
    mask_shifted: np.ndarray
    reconstructed_real: np.ndarray
    max_imag_residual: float
    total_coefficients: int
    retained_coefficients: int
    fft_time_ms: float
    selection_time_ms: float
    ifft_time_ms: float


@dataclass(frozen=True)
class FourierCompressionResult:
    """Aggregated outputs across grayscale (1-channel) or RGB (3-channel) processing."""

    processing_mode: str
    height: int
    width: int
    channels: int
    original_array: np.ndarray
    reconstructed_real: np.ndarray
    spectrum_unshifted: np.ndarray
    spectrum_shifted_vis: np.ndarray
    mask_shifted_vis: np.ndarray
    max_imag_residual: float
    total_coefficients: int
    retained_coefficients: int
    requested_retention_pct: float
    actual_retention_pct: float
    fft_time_ms: float
    selection_time_ms: float
    ifft_time_ms: float


def validate_retention_percentage(retention_pct: float) -> float:
    """Validate that retention percentage lies in (0, 100] and is finite."""
    if not isinstance(retention_pct, (int, float)) or isinstance(retention_pct, bool):
        raise ValueError("Retention percentage must be a numeric value.")
    value = float(retention_pct)
    if not np.isfinite(value):
        raise ValueError("Retention percentage must be finite.")
    if value <= 0.0 or value > 100.0:
        raise ValueError(
            "Retention percentage must be strictly greater than 0% and at most 100%."
        )
    return value


def validate_spatial_array(image: np.ndarray) -> np.ndarray:
    """Validate 2D or 3D spatial array shape, finiteness, and convert to float64."""
    arr = np.asarray(image, dtype=np.float64)
    if arr.ndim not in (2, 3):
        raise ValueError(f"Expected a 2D or 3D image array, got shape {arr.shape}.")
    if arr.ndim == 3 and arr.shape[2] != 3:
        raise ValueError(f"Expected 3 channels for RGB array, got shape {arr.shape}.")
    if arr.shape[0] < 1 or arr.shape[1] < 1:
        raise ValueError(f"Image dimensions must be positive, got shape {arr.shape}.")
    if not np.all(np.isfinite(arr)):
        raise ValueError("Input image array contains non-finite (NaN or Inf) values.")
    return arr


def build_conjugate_symmetric_mask(
    spectrum_unshifted: np.ndarray,
    retention_pct: float,
) -> Tuple[np.ndarray, int]:
    """
    Build a deterministic, conjugate-symmetric boolean retention mask on an unshifted
    2D DFT grid by ranking conjugate orbits according to coefficient magnitude.

    Conjugate symmetry for real M x N input:
        F[u, v] == conj(F[(-u) mod M, (-v) mod N])

    Self-conjugate points satisfy u == (-u) mod M and v == (-v) mod N (size-1 orbits).
    All other points form disjoint conjugate pairs (size-2 orbits).
    Orbits are sorted deterministically by descending orbit magnitude, breaking ties
    by ascending row-major canonical linear index.
    """
    if spectrum_unshifted.ndim != 2:
        raise ValueError("Conjugate-symmetric mask requires a 2D spectrum array.")
    retention = validate_retention_percentage(retention_pct)
    rows, cols = spectrum_unshifted.shape
    total_coeffs = rows * cols

    if retention == 100.0:
        return np.ones((rows, cols), dtype=bool), total_coeffs

    u = np.arange(rows, dtype=np.int64)[:, None]
    v = np.arange(cols, dtype=np.int64)[None, :]
    u_conj = (-u) % rows
    v_conj = (-v) % cols

    idx = u * cols + v
    idx_conj = u_conj * cols + v_conj

    # Canonical representative: one index per conjugate orbit
    canon_indices = np.flatnonzero(idx <= idx_conj)
    partner_indices = idx_conj.ravel()[canon_indices]
    orbit_sizes = np.where(canon_indices == partner_indices, 1, 2)

    magnitudes = np.abs(spectrum_unshifted).ravel()
    orbit_mags = np.maximum(magnitudes[canon_indices], magnitudes[partner_indices])

    # Stable descending magnitude sort preserves ascending canon_indices on ties
    order = np.argsort(-orbit_mags, kind="stable")
    sorted_sizes = orbit_sizes[order]
    cum_sizes = np.cumsum(sorted_sizes)

    target_count = max(1, int(round(total_coeffs * retention / 100.0)))
    idx_ge = int(np.searchsorted(cum_sizes, target_count, side="left"))

    if idx_ge >= len(cum_sizes):
        k = len(cum_sizes)
    elif idx_ge == 0:
        k = 1
    else:
        under = int(cum_sizes[idx_ge - 1])
        over = int(cum_sizes[idx_ge])
        # Choose count closest to target_count; prefer over on exact tie
        if (target_count - under) < (over - target_count):
            k = idx_ge
        else:
            k = idx_ge + 1

    selected_order = order[:k]
    selected_canon = canon_indices[selected_order]
    selected_partners = partner_indices[selected_order]

    mask_flat = np.zeros(total_coeffs, dtype=bool)
    mask_flat[selected_canon] = True
    mask_flat[selected_partners] = True
    mask = mask_flat.reshape(rows, cols)
    retained_count = int(cum_sizes[k - 1])
    return mask, retained_count


def is_conjugate_symmetric_mask(mask_unshifted: np.ndarray) -> bool:
    """Verify exact conjugate symmetry of a 2D unshifted mask array."""
    rows, cols = mask_unshifted.shape
    u = np.arange(rows, dtype=np.int64)[:, None]
    v = np.arange(cols, dtype=np.int64)[None, :]
    partner_mask = mask_unshifted[(-u) % rows, (-v) % cols]
    return bool(np.array_equal(mask_unshifted, partner_mask))


def compress_2d_channel(
    channel: np.ndarray,
    retention_pct: float,
) -> FourierChannelResult:
    """
    Execute the 2D FFT -> centered shift -> magnitude-ranked symmetric selection ->
    inverse shift -> 2D IFFT pipeline on a single real-valued 2D channel.

    Uses NumPy's unnormalized forward 2D FFT (`numpy.fft.fft2`) and 1/(M*N) normalized
    inverse 2D FFT (`numpy.fft.ifft2`).
    """
    arr = np.asarray(channel, dtype=np.float64)
    if arr.ndim != 2:
        raise ValueError(f"Expected 2D channel array, got shape {arr.shape}.")

    # Stage 1: Forward 2D FFT & centering
    t_fft_start = time.perf_counter()
    spectrum_unshifted = np.fft.fft2(arr)
    spectrum_shifted = np.fft.fftshift(spectrum_unshifted)
    fft_time_ms = (time.perf_counter() - t_fft_start) * 1000.0

    # Stage 2: Energy/magnitude-based conjugate-symmetric coefficient selection
    t_sel_start = time.perf_counter()
    mask_unshifted, retained_count = build_conjugate_symmetric_mask(
        spectrum_unshifted, retention_pct
    )
    mask_shifted = np.fft.fftshift(mask_unshifted)
    filtered_shifted = spectrum_shifted * mask_shifted
    selection_time_ms = (time.perf_counter() - t_sel_start) * 1000.0

    # Stage 3: Inverse shift & Inverse 2D FFT
    t_ifft_start = time.perf_counter()
    filtered_unshifted = np.fft.ifftshift(filtered_shifted)
    recon_complex = np.fft.ifft2(filtered_unshifted)
    max_imag_residual = float(np.max(np.abs(recon_complex.imag)))
    reconstructed_real = np.array(recon_complex.real, dtype=np.float64, copy=True)
    ifft_time_ms = (time.perf_counter() - t_ifft_start) * 1000.0

    return FourierChannelResult(
        spectrum_unshifted=spectrum_unshifted,
        spectrum_shifted=spectrum_shifted,
        mask_unshifted=mask_unshifted,
        mask_shifted=mask_shifted,
        reconstructed_real=reconstructed_real,
        max_imag_residual=max_imag_residual,
        total_coefficients=arr.size,
        retained_coefficients=retained_count,
        fft_time_ms=fft_time_ms,
        selection_time_ms=selection_time_ms,
        ifft_time_ms=ifft_time_ms,
    )


def run_fourier_compression(
    image_array: np.ndarray,
    retention_pct: float,
    processing_mode: str = "grayscale",
) -> FourierCompressionResult:
    """
    Run 2D Fourier transform compression on a grayscale (M x N) or RGB (M x N x 3)
    float64 spatial array in [0, 255].
    """
    arr = validate_spatial_array(image_array)
    retention = validate_retention_percentage(retention_pct)

    if processing_mode not in ("grayscale", "rgb"):
        raise ValueError(
            f"Unsupported processing_mode '{processing_mode}'. Expected 'grayscale' or 'rgb'."
        )

    if processing_mode == "grayscale":
        if arr.ndim == 3:
            raise ValueError("Grayscale processing mode requires a 2D spatial array.")
        res = compress_2d_channel(arr, retention)
        height, width = arr.shape
        total_coeffs = res.total_coefficients
        retained_coeffs = res.retained_coefficients
        return FourierCompressionResult(
            processing_mode="grayscale",
            height=height,
            width=width,
            channels=1,
            original_array=arr,
            reconstructed_real=res.reconstructed_real,
            spectrum_unshifted=res.spectrum_unshifted,
            spectrum_shifted_vis=np.abs(res.spectrum_shifted),
            mask_shifted_vis=res.mask_shifted,
            max_imag_residual=res.max_imag_residual,
            total_coefficients=total_coeffs,
            retained_coefficients=retained_coeffs,
            requested_retention_pct=retention,
            actual_retention_pct=100.0 * retained_coeffs / total_coeffs,
            fft_time_ms=res.fft_time_ms,
            selection_time_ms=res.selection_time_ms,
            ifft_time_ms=res.ifft_time_ms,
        )

    # Explicit optional RGB per-channel mode
    if arr.ndim != 3 or arr.shape[2] != 3:
        raise ValueError("RGB processing mode requires an (M, N, 3) array.")

    height, width, channels = arr.shape
    channel_results = [
        compress_2d_channel(arr[:, :, ch], retention) for ch in range(channels)
    ]

    reconstructed_real = np.stack(
        [cr.reconstructed_real for cr in channel_results], axis=2
    )
    spectrum_unshifted = np.stack(
        [cr.spectrum_unshifted for cr in channel_results], axis=2
    )
    # Channel-averaged magnitude spectrum for visualization
    spectrum_shifted_vis = np.mean(
        [np.abs(cr.spectrum_shifted) for cr in channel_results], axis=0
    )
    # Union mask across channels for mask visualization (or luminance channel 0)
    mask_shifted_vis = np.logical_or.reduce(
        [cr.mask_shifted for cr in channel_results]
    )

    total_coeffs = sum(cr.total_coefficients for cr in channel_results)
    retained_coeffs = sum(cr.retained_coefficients for cr in channel_results)

    return FourierCompressionResult(
        processing_mode="rgb",
        height=height,
        width=width,
        channels=channels,
        original_array=arr,
        reconstructed_real=reconstructed_real,
        spectrum_unshifted=spectrum_unshifted,
        spectrum_shifted_vis=spectrum_shifted_vis,
        mask_shifted_vis=mask_shifted_vis,
        max_imag_residual=max(cr.max_imag_residual for cr in channel_results),
        total_coefficients=total_coeffs,
        retained_coefficients=retained_coeffs,
        requested_retention_pct=retention,
        actual_retention_pct=100.0 * retained_coeffs / total_coeffs,
        fft_time_ms=sum(cr.fft_time_ms for cr in channel_results),
        selection_time_ms=sum(cr.selection_time_ms for cr in channel_results),
        ifft_time_ms=sum(cr.ifft_time_ms for cr in channel_results),
    )


def compute_log_magnitude_spectrum(spectrum_or_magnitude_shifted: np.ndarray) -> np.ndarray:
    """Compute numerically safe centered log-magnitude spectrum: log1p(|F_shifted|)."""
    mag = np.abs(np.asarray(spectrum_or_magnitude_shifted))
    return np.log1p(mag.astype(np.float64))
