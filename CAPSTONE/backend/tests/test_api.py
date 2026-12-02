"""Integration tests for the FastAPI Fourier compression API."""

from __future__ import annotations

import csv
from io import BytesIO, StringIO
import json
from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image
import pytest

from app.core.config import settings
from app.main import app
from app.services.storage_service import result_store


@pytest.fixture(autouse=True)
def clean_store():
    result_store.clear_all()
    yield
    result_store.clear_all()


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def _make_sample_png_bytes(width: int = 64, height: int = 48, mode: str = "RGB") -> bytes:
    x = np.linspace(0, 255, width, dtype=np.uint8)[None, :]
    y = np.linspace(0, 255, height, dtype=np.uint8)[:, None]
    if mode == "L":
        arr = ((x.astype(np.uint16) + y.astype(np.uint16)) // 2).astype(np.uint8)
    else:
        r = np.broadcast_to(x, (height, width))
        g = np.broadcast_to(y, (height, width))
        b = ((r.astype(np.uint16) + g.astype(np.uint16)) // 2).astype(np.uint8)
        arr = np.stack([r, g, b], axis=2)
    buf = BytesIO()
    Image.fromarray(arr, mode=mode).save(buf, format="PNG")
    return buf.getvalue()


def _make_sample_jpeg_bytes(width: int = 48, height: int = 48) -> bytes:
    arr = np.random.default_rng(11).integers(0, 256, size=(height, width, 3), dtype=np.uint8)
    buf = BytesIO()
    Image.fromarray(arr, mode="RGB").save(buf, format="JPEG", quality=92)
    return buf.getvalue()


class TestHealthEndpoint:
    def test_root_ok(self, client: TestClient) -> None:
        resp = client.get("/")
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"

    def test_cors_origin_list_strips_trailing_slash(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(settings, "cors_origins", "https://app.example.com/ , http://localhost:5173/")
        assert settings.cors_origin_list == [
            "https://app.example.com",
            "http://localhost:5173",
        ]

    def test_health_ok(self, client: TestClient) -> None:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert "python_version" in data
        assert "numpy_version" in data
        assert data["max_upload_size_bytes"] == settings.max_upload_size_bytes


class TestCompressEndpoint:
    def test_valid_png_compress_grayscale_default(self, client: TestClient) -> None:
        png_bytes = _make_sample_png_bytes(64, 48, mode="RGB")
        resp = client.post(
            "/api/compress",
            files={"file": ("gradient_sample.png", png_bytes, "image/png")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["input_metadata"]["detected_format"] == "PNG"
        assert body["input_metadata"]["processing_mode"] == "grayscale"
        assert body["input_metadata"]["width"] == 64
        assert body["input_metadata"]["height"] == 48
        assert body["compression"]["total_coefficients"] == 64 * 48
        assert 1 <= body["compression"]["retained_coefficients"] <= 64 * 48
        assert body["parseval"]["passed"] is True
        assert body["quality"]["max_imag_residual"] < 1e-10

        # Total processing time must cover the sequential stage timings
        t = body["timings"]
        stage_sum = (
            t["fft_time_ms"]
            + t["selection_time_ms"]
            + t["ifft_time_ms"]
            + t["evaluation_time_ms"]
        )
        assert t["total_processing_time_ms"] >= stage_sum

    def test_valid_jpeg_compress_rgb_mode(self, client: TestClient) -> None:
        jpg_bytes = _make_sample_jpeg_bytes(40, 32)
        resp = client.post(
            "/api/compress",
            files={"file": ("photo.jpg", jpg_bytes, "image/jpeg")},
            data={"retention_pct": "20", "processing_mode": "rgb"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["input_metadata"]["detected_format"] == "JPEG"
        assert body["input_metadata"]["processing_mode"] == "rgb"
        assert body["input_metadata"]["channels_processed"] == 3
        assert body["compression"]["total_coefficients"] == 40 * 32 * 3
        assert body["parseval"]["passed"] is True

    def test_lossless_100_percent_returns_infinite_psnr_safely(self, client: TestClient) -> None:
        # Constant zero image has exact 0.0 MSE on 100% retention -> infinite PSNR
        buf = BytesIO()
        Image.fromarray(np.zeros((32, 32), dtype=np.uint8), mode="L").save(buf, format="PNG")
        resp = client.post(
            "/api/compress",
            files={"file": ("zeros.png", buf.getvalue(), "image/png")},
            data={"retention_pct": "100"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["quality"]["mse"] == 0.0
        assert body["quality"]["psnr_is_infinite"] is True
        assert body["quality"]["psnr_db"] is None
        assert body["parseval"]["passed"] is True

    def test_reject_disguised_non_image_file(self, client: TestClient) -> None:
        resp = client.post(
            "/api/compress",
            files={"file": ("fake.png", b"not actually a png file", "image/png")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 400
        assert resp.json()["code"] == "invalid_image"

    def test_reject_unsupported_image_format_gif(self, client: TestClient) -> None:
        buf = BytesIO()
        Image.new("RGB", (16, 16), color=(10, 20, 30)).save(buf, format="GIF")
        resp = client.post(
            "/api/compress",
            files={"file": ("anim.png", buf.getvalue(), "image/png")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 400
        assert resp.json()["code"] == "unsupported_format"

    def test_reject_empty_file(self, client: TestClient) -> None:
        resp = client.post(
            "/api/compress",
            files={"file": ("empty.png", b"", "image/png")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 400
        assert resp.json()["code"] == "empty_file"

    def test_reject_oversized_file(self, client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(settings, "max_upload_size_bytes", 512)
        jpg_bytes = _make_sample_jpeg_bytes(128, 128)
        assert len(jpg_bytes) > 512
        resp = client.post(
            "/api/compress",
            files={"file": ("big.jpg", jpg_bytes, "image/jpeg")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 413
        assert resp.json()["code"] == "payload_too_large"

    def test_reject_oversized_dimensions(self, client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(settings, "max_image_dimension", 32)
        png_bytes = _make_sample_png_bytes(64, 64)
        resp = client.post(
            "/api/compress",
            files={"file": ("wide.png", png_bytes, "image/png")},
            data={"retention_pct": "10"},
        )
        assert resp.status_code == 413
        assert resp.json()["code"] == "payload_too_large"

    @pytest.mark.parametrize("bad_ret", ["0", "-5", "105", "not_a_number"])
    def test_reject_invalid_retention(self, client: TestClient, bad_ret: str) -> None:
        png_bytes = _make_sample_png_bytes(32, 32)
        resp = client.post(
            "/api/compress",
            files={"file": ("ok.png", png_bytes, "image/png")},
            data={"retention_pct": bad_ret},
        )
        assert resp.status_code == 422


class TestExperimentAndArtifactEndpoints:
    def test_experiment_and_downloads(self, client: TestClient) -> None:
        png_bytes = _make_sample_png_bytes(48, 48, mode="L")
        exp_resp = client.post(
            "/api/experiment",
            files={"file": ("sample.png", png_bytes, "image/png")},
            data={"retention_percentages": "1, 5, 10, 20, 100"},
        )
        assert exp_resp.status_code == 200
        exp = exp_resp.json()
        assert exp["requested_retentions"] == [1.0, 5.0, 10.0, 20.0, 100.0]
        assert len(exp["results"]) == 5

        # Monotonic decrease in MSE as retention increases from 1% to 100%
        mses = [r["quality"]["mse"] for r in exp["results"]]
        assert mses[0] >= mses[1] >= mses[2] >= mses[3] >= mses[4]

        first = exp["results"][0]
        rid = first["result_id"]

        # Retrieve stored metadata
        meta_resp = client.get(f"/api/results/{rid}")
        assert meta_resp.status_code == 200
        assert meta_resp.json()["result_id"] == rid

        # Retrieve PNG visualizations
        for suffix in ("original", "image", "spectrum", "mask"):
            img_resp = client.get(f"/api/results/{rid}/{suffix}")
            assert img_resp.status_code == 200
            assert img_resp.headers["content-type"] == "image/png"
            decoded = Image.open(BytesIO(img_resp.content))
            assert decoded.size == (48, 48)

        # Single JSON report download without private local paths
        json_dl = client.get(f"/api/results/{rid}/download?format=json")
        assert json_dl.status_code == 200
        parsed_json = json.loads(json_dl.text)
        assert parsed_json["result_id"] == rid
        assert str(Path(__file__).resolve().parents[1]) not in json_dl.text

        # Single CSV report download
        csv_dl = client.get(f"/api/results/{rid}/download?format=csv")
        assert csv_dl.status_code == 200
        rows = list(csv.reader(StringIO(csv_dl.text)))
        assert len(rows) == 2

        # Experiment JSON and CSV downloads
        exp_id = exp["experiment_id"]
        exp_csv = client.get(f"/api/experiments/{exp_id}/download?format=csv")
        assert exp_csv.status_code == 200
        exp_rows = list(csv.reader(StringIO(exp_csv.text)))
        assert len(exp_rows) == 6  # header + 5 retention runs

        exp_json = client.get(f"/api/experiments/{exp_id}/download?format=json")
        assert exp_json.status_code == 200
        assert len(json.loads(exp_json.text)["results"]) == 5

    def test_missing_or_traversal_result_id_returns_404(self, client: TestClient) -> None:
        assert client.get("/api/results/nonexistent123").status_code == 404
        assert client.get("/api/results/..%2F..%2Fetc%2Fpasswd/image").status_code == 404

    def test_exif_orientation_applied_on_upload(self, client: TestClient) -> None:
        # 40x24 JPEG tagged with EXIF Orientation=6 (rotate 270 CW / 90 CCW -> 24x40)
        arr = np.random.default_rng(55).integers(0, 256, size=(24, 40, 3), dtype=np.uint8)
        img = Image.fromarray(arr, mode="RGB")
        exif = img.getexif()
        exif[274] = 6  # Orientation tag
        buf = BytesIO()
        img.save(buf, format="JPEG", exif=exif.tobytes())

        resp = client.post(
            "/api/compress",
            files={"file": ("rotated.jpg", buf.getvalue(), "image/jpeg")},
            data={"retention_pct": "10", "processing_mode": "grayscale"},
        )
        assert resp.status_code == 200
        meta = resp.json()["input_metadata"]
        assert (meta["width"], meta["height"]) == (24, 40)

    @pytest.mark.parametrize("dims", [(53, 31), (80, 45), (37, 50)])
    def test_arbitrary_odd_and_rectangular_dimensions(
        self, client: TestClient, dims: tuple[int, int]
    ) -> None:
        w, h = dims
        png_bytes = _make_sample_png_bytes(w, h, mode="RGB")
        resp = client.post(
            "/api/compress",
            files={"file": (f"rect_{w}x{h}.png", png_bytes, "image/png")},
            data={"retention_pct": "20", "processing_mode": "grayscale"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["input_metadata"]["width"] == w
        assert body["input_metadata"]["height"] == h
        assert body["compression"]["total_coefficients"] == w * h
        assert body["parseval"]["passed"] is True

    def test_full_eight_retention_experiment_sweep(self, client: TestClient) -> None:
        jpg_bytes = _make_sample_jpeg_bytes(48, 36)
        resp = client.post(
            "/api/experiment",
            files={"file": ("sweep.jpg", jpg_bytes, "image/jpeg")},
            data={"retention_percentages": "1,5,10,20,40,60,80,100"},
        )
        assert resp.status_code == 200
        exp = resp.json()
        assert exp["requested_retentions"] == [1.0, 5.0, 10.0, 20.0, 40.0, 60.0, 80.0, 100.0]
        assert len(exp["results"]) == 8
        assert all(r["parseval"]["passed"] is True for r in exp["results"])

