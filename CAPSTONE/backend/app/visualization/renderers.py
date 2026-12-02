"""PNG rendering helpers for reconstructed images, centered log spectra, and masks."""

from __future__ import annotations

from io import BytesIO

import matplotlib
matplotlib.use("Agg")
from matplotlib import colormaps  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

from app.algorithms.fourier import compute_log_magnitude_spectrum  # noqa: E402


def array_to_display_png_bytes(image_array: np.ndarray) -> bytes:
    """
    Clip float64 intensity values to [0, 255], round to uint8, and encode as PNG.

    Used strictly for visual display and PNG export so metric calculations on the
    unclipped float64 reconstruction remain unaltered.
    """
    clipped = np.clip(np.rint(image_array), 0, 255).astype(np.uint8)
    if clipped.ndim == 2:
        pil_img = Image.fromarray(clipped, mode="L")
    elif clipped.ndim == 3 and clipped.shape[2] == 3:
        pil_img = Image.fromarray(clipped, mode="RGB")
    else:
        raise ValueError(f"Unsupported display array shape: {clipped.shape}")

    buf = BytesIO()
    pil_img.save(buf, format="PNG")
    return buf.getvalue()


def render_spectrum_png_bytes(spectrum_shifted_mag: np.ndarray) -> bytes:
    """
    Render centered log-magnitude spectrum log1p(|F_shifted|) as a colormapped RGB PNG.
    """
    log_mag = compute_log_magnitude_spectrum(spectrum_shifted_mag)
    min_val = float(np.min(log_mag))
    max_val = float(np.max(log_mag))

    if max_val > min_val:
        normalized = (log_mag - min_val) / (max_val - min_val)
    else:
        normalized = np.zeros_like(log_mag, dtype=np.float64)

    cmap = colormaps["inferno"]
    rgba = (cmap(normalized) * 255.0).astype(np.uint8)
    rgb = rgba[:, :, :3]
    pil_img = Image.fromarray(rgb, mode="RGB")

    buf = BytesIO()
    pil_img.save(buf, format="PNG")
    return buf.getvalue()


def render_mask_png_bytes(mask_shifted: np.ndarray) -> bytes:
    """
    Render the centered binary retention mask as a high-contrast RGB PNG:
    retained coefficients in bright cyan (#38bdf8), discarded in deep navy (#0b1220).
    """
    mask = np.asarray(mask_shifted, dtype=bool)
    if mask.ndim != 2:
        raise ValueError(f"Expected 2D mask array, got shape {mask.shape}")

    rgb = np.empty((*mask.shape, 3), dtype=np.uint8)
    rgb[~mask] = (11, 18, 32)
    rgb[mask] = (56, 189, 248)
    pil_img = Image.fromarray(rgb, mode="RGB")

    buf = BytesIO()
    pil_img.save(buf, format="PNG")
    return buf.getvalue()

