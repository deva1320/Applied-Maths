"""Unit tests for the 2D Fourier Transform compression engine and mathematical metrics."""

from __future__ import annotations

import math
import numpy as np
import pytest

from app.algorithms.fourier import (
    build_conjugate_symmetric_mask,
    compress_2d_channel,
    compute_log_magnitude_spectrum,
    is_conjugate_symmetric_mask,
    run_fourier_compression,
    validate_retention_percentage,
)
from app.evaluation.metrics import (
    compute_compression_ratios,
    compute_mse,
    compute_parseval_check,
    compute_psnr,
    evaluate_compression,
)


class TestValidationAndEdgeCases:
    @pytest.mark.parametrize("bad_value", [0, 0.0, -1.0, -0.001, 100.01, 150.0, float("nan"), float("inf")])
    def test_invalid_retention_rejected(self, bad_value: float) -> None:
        with pytest.raises(ValueError):
            validate_retention_percentage(bad_value)

    def test_boolean_retention_rejected(self) -> None:
        with pytest.raises(ValueError):
            validate_retention_percentage(True)  # type: ignore[arg-type]

    def test_zero_retention_never_divides_by_zero_in_ratios(self) -> None:
        with pytest.raises(ValueError):
            compute_compression_ratios(100, 0)

    def test_non_finite_spatial_array_rejected(self) -> None:
        arr = np.ones((16, 16), dtype=np.float64)
        arr[4, 4] = np.nan
        with pytest.raises(ValueError):
            run_fourier_compression(arr, 10.0)


class TestFourierIdentityAndSymmetry:
    @pytest.mark.parametrize("shape", [(32, 32), (31, 47), (32, 47), (31, 48), (64, 48)])
    def test_full_retention_reconstructs_identity(self, shape: tuple[int, int]) -> None:
        rng = np.random.default_rng(42)
        image = rng.uniform(0.0, 255.0, size=shape)

        res = run_fourier_compression(image, 100.0, processing_mode="grayscale")
        assert res.reconstructed_real.shape == shape
        assert np.all(np.isfinite(res.reconstructed_real))
        assert res.retained_coefficients == image.size
        assert res.max_imag_residual < 1e-10
        assert np.allclose(res.reconstructed_real, image, atol=1e-10, rtol=1e-10)

    @pytest.mark.parametrize("shape", [(16, 16), (17, 23), (18, 25), (25, 18), (64, 64)])
    @pytest.mark.parametrize("retention", [1.0, 5.0, 10.0, 20.0, 50.0])
    def test_conjugate_symmetry_preserved_across_shapes_and_retentions(
        self, shape: tuple[int, int], retention: float
    ) -> None:
        rng = np.random.default_rng(123)
        image = rng.uniform(0.0, 255.0, size=shape)
        spectrum = np.fft.fft2(image)

        mask, retained_count = build_conjugate_symmetric_mask(spectrum, retention)
        assert is_conjugate_symmetric_mask(mask)
        assert int(np.sum(mask)) == retained_count
        assert 1 <= retained_count <= image.size

        channel_res = compress_2d_channel(image, retention)
        assert channel_res.max_imag_residual < 1e-10
        assert np.all(np.isfinite(channel_res.reconstructed_real))

    def test_deterministic_selection_with_equal_magnitudes(self) -> None:
        # 2D impulse at (0, 0) yields uniform constant magnitude everywhere
        impulse = np.zeros((15, 17), dtype=np.float64)
        impulse[0, 0] = 255.0
        spectrum = np.fft.fft2(impulse)
        assert np.allclose(np.abs(spectrum), 255.0)

        mask1, count1 = build_conjugate_symmetric_mask(spectrum, 10.0)
        mask2, count2 = build_conjugate_symmetric_mask(spectrum, 10.0)
        assert count1 == count2
        assert np.array_equal(mask1, mask2)
        assert is_conjugate_symmetric_mask(mask1)

    def test_high_energy_retains_low_frequency_signal(self) -> None:
        # Smooth low-frequency cosine wave has energy concentrated near DC/low frequencies
        rows, cols = 64, 64
        x = np.arange(rows)[:, None]
        y = np.arange(cols)[None, :]
        wave = 127.5 + 100.0 * np.cos(2.0 * np.pi * x / rows) * np.cos(2.0 * np.pi * y / cols)

        res = run_fourier_compression(wave, 1.0, processing_mode="grayscale")
        mse = compute_mse(wave, res.reconstructed_real)
        # Retaining largest-magnitude coefficients captures the low-frequency wave cleanly
        assert mse < 1e-10


class TestSpecialImages:
    def test_constant_image(self) -> None:
        const_img = np.full((32, 32), 140.0, dtype=np.float64)
        res = run_fourier_compression(const_img, 1.0, processing_mode="grayscale")
        eval_res = evaluate_compression(
            const_img,
            res.reconstructed_real,
            res.spectrum_unshifted,
            res.mask_shifted_vis,
            res.total_coefficients,
            res.retained_coefficients,
            mask_is_shifted=True,
        )
        assert eval_res.mse < 1e-18
        assert eval_res.parseval_passed
        assert np.isclose(eval_res.energy_retention_pct, 100.0, atol=1e-10)

    def test_zero_image(self) -> None:
        zeros = np.zeros((21, 29), dtype=np.float64)
        res = run_fourier_compression(zeros, 5.0, processing_mode="grayscale")
        eval_res = evaluate_compression(
            zeros,
            res.reconstructed_real,
            res.spectrum_unshifted,
            res.mask_shifted_vis,
            res.total_coefficients,
            res.retained_coefficients,
            mask_is_shifted=True,
        )
        assert eval_res.mse == 0.0
        assert eval_res.psnr_is_infinite
        assert math.isinf(eval_res.psnr_db)
        assert eval_res.parseval_passed

    def test_rgb_mode_consistency(self) -> None:
        rng = np.random.default_rng(7)
        rgb = rng.uniform(0.0, 255.0, size=(32, 40, 3))
        res_full = run_fourier_compression(rgb, 100.0, processing_mode="rgb")
        assert res_full.reconstructed_real.shape == (32, 40, 3)
        assert np.allclose(res_full.reconstructed_real, rgb, atol=1e-10)
        assert res_full.total_coefficients == 32 * 40 * 3

        res_10 = run_fourier_compression(rgb, 10.0, processing_mode="rgb")
        ev = evaluate_compression(
            rgb,
            res_10.reconstructed_real,
            res_10.spectrum_unshifted,
            res_10.mask_shifted_vis,
            res_10.total_coefficients,
            res_10.retained_coefficients,
            mask_is_shifted=True,
        )
        assert ev.parseval_passed
        assert 0.0 < ev.energy_retention_pct <= 100.0


class TestMetricsAndParseval:
    def test_mse_zero_and_psnr_infinite_for_identical_arrays(self) -> None:
        a = np.array([[10.0, 20.0], [30.0, 255.0]], dtype=np.float64)
        mse = compute_mse(a, a.copy())
        assert mse == 0.0
        psnr = compute_psnr(mse)
        assert math.isinf(psnr) and psnr > 0

    def test_mse_and_psnr_known_values(self) -> None:
        orig = np.array([[0.0, 0.0], [0.0, 0.0]], dtype=np.float64)
        recon = np.array([[1.0, 1.0], [1.0, 1.0]], dtype=np.float64)
        mse = compute_mse(orig, recon)
        assert np.isclose(mse, 1.0)
        expected_psnr = 10.0 * math.log10(255.0 ** 2 / 1.0)
        assert np.isclose(compute_psnr(mse), expected_psnr)

    @pytest.mark.parametrize("shape", [(16, 16), (25, 37), (24, 37), (37, 24), (65, 65)])
    def test_parseval_identity_odd_and_even_dimensions(self, shape: tuple[int, int]) -> None:
        rng = np.random.default_rng(999)
        arr = rng.uniform(0.0, 255.0, size=shape)
        spec = np.fft.fft2(arr)
        p = compute_parseval_check(arr, spec, rel_tol=1e-10, abs_tol=1e-8)
        assert p.passed
        assert p.relative_error < 1e-12
        assert np.isclose(p.spatial_energy, p.frequency_energy_normalized, rtol=1e-12)
        # Ensure unnormalized energy differs by factor M*N (for M*N > 1)
        assert p.frequency_energy_unnormalized > p.spatial_energy

    def test_log_magnitude_spectrum_safe_for_zero(self) -> None:
        zeros = np.zeros((8, 8), dtype=np.complex128)
        log_spec = compute_log_magnitude_spectrum(zeros)
        assert np.all(log_spec == 0.0)
        assert np.all(np.isfinite(log_spec))


class TestAdditionalRegressionCases:
    def test_eight_level_retention_sweep_monotonic_and_valid(self) -> None:
        rng = np.random.default_rng(2026)
        # Smooth + textured synthetic grayscale array (73 x 29 odd non-square)
        x = np.linspace(0, 255, 29)[None, :]
        y = np.linspace(0, 255, 73)[:, None]
        img = np.clip(120 + 60 * np.sin(x / 5.0) + 40 * np.cos(y / 8.0) + rng.normal(0, 12, (73, 29)), 0, 255)

        levels = [1.0, 5.0, 10.0, 20.0, 40.0, 60.0, 80.0, 100.0]
        mses = []
        for r in levels:
            res = run_fourier_compression(img, r, processing_mode="grayscale")
            ev = evaluate_compression(
                img,
                res.reconstructed_real,
                res.spectrum_unshifted,
                res.mask_shifted_vis,
                res.total_coefficients,
                res.retained_coefficients,
                mask_is_shifted=True,
            )
            assert res.max_imag_residual < 1e-10
            assert ev.parseval_passed
            assert is_conjugate_symmetric_mask(np.fft.ifftshift(res.mask_shifted_vis))
            mses.append(ev.mse)

        for earlier, later in zip(mses, mses[1:]):
            assert earlier >= later - 1e-12
        assert mses[-1] < 1e-18

    def test_black_and_white_binary_image(self) -> None:
        bw = np.zeros((32, 32), dtype=np.float64)
        bw[8:24, 8:24] = 255.0
        res_20 = run_fourier_compression(bw, 20.0, processing_mode="grayscale")
        assert np.all(np.isfinite(res_20.reconstructed_real))
        assert res_20.max_imag_residual < 1e-10
        res_100 = run_fourier_compression(bw, 100.0, processing_mode="grayscale")
        assert compute_mse(bw, res_100.reconstructed_real) < 1e-18

    @pytest.mark.parametrize("shape", [(1, 1), (2, 2), (3, 2), (2, 3)])
    def test_very_small_valid_images(self, shape: tuple[int, int]) -> None:
        rng = np.random.default_rng(17)
        tiny = rng.uniform(0.0, 255.0, size=shape)
        res = run_fourier_compression(tiny, 10.0, processing_mode="grayscale")
        assert res.reconstructed_real.shape == shape
        assert 1 <= res.retained_coefficients <= tiny.size
        assert np.all(np.isfinite(res.reconstructed_real))
        res_full = run_fourier_compression(tiny, 100.0, processing_mode="grayscale")
        assert np.allclose(res_full.reconstructed_real, tiny, atol=1e-10)


