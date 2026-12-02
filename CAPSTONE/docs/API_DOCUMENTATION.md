# API Documentation

Base URL (local development): `http://127.0.0.1:8000`

---

## 1. Health Check

### `GET /api/health`

Returns runtime status, library versions, and upload limits.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "app_name": "Fourier Transform Image Compression API",
  "version": "1.0.0",
  "python_version": "3.13.7",
  "numpy_version": "2.5.5",
  "pillow_version": "12.3.0",
  "fastapi_version": "0.165.0",
  "max_upload_size_bytes": 15728640,
  "max_image_dimension": 4096
}
```

---

## 2. Single Image Compression

### `POST /api/compress`

Content-Type: `multipart/form-data`

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `file` | File | Yes | PNG, JPG, or JPEG image (validated by decoded image content) |
| `retention_pct` | float | Yes | Target percentage of Fourier coefficients to retain, $0 < r \le 100$ |
| `processing_mode` | string | No | `"grayscale"` (default) or `"rgb"` |

**Example Response `200 OK`:**
```json
{
  "result_id": "a1b2c3d4e5f67890a1b2c3d4e5f67890",
  "timestamp": "2026-12-02T12:00:00+00:00",
  "software_versions": {
    "python": "3.13.7",
    "numpy": "2.5.5",
    "pillow": "12.3.0",
    "fastapi": "0.165.0"
  },
  "input_metadata": {
    "filename": "sample.png",
    "detected_format": "PNG",
    "original_mode": "RGB",
    "processing_mode": "grayscale",
    "width": 512,
    "height": 512,
    "channels_processed": 1,
    "file_size_bytes": 204800
  },
  "compression": {
    "requested_retention_pct": 10.0,
    "actual_retention_pct": 10.000228881835938,
    "total_coefficients": 262144,
    "retained_coefficients": 26215,
    "coefficient_reduction_ratio": 9.999771123402632,
    "coefficient_reduction_pct": 89.99977111816406,
    "energy_retention_pct": 99.412,
    "retained_spectral_energy": 4381234567.8
  },
  "quality": {
    "mse": 18.42,
    "psnr_db": 35.478,
    "psnr_is_infinite": false,
    "psnr_display": "35.48 dB",
    "max_imag_residual": 1.13e-13
  },
  "parseval": {
    "spatial_energy": 4407148201.0,
    "frequency_energy_unnormalized": 1155308437874278.4,
    "frequency_energy_normalized": 4407148201.0,
    "absolute_error": 1.9e-06,
    "relative_error": 4.3e-16,
    "tolerance_rel": 1e-10,
    "tolerance_abs": 1e-08,
    "passed": true
  },
  "timings": {
    "fft_time_ms": 6.41,
    "selection_time_ms": 14.22,
    "ifft_time_ms": 6.85,
    "evaluation_time_ms": 2.91,
    "total_processing_time_ms": 30.62
  },
  "urls": {
    "result": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890",
    "original_image": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/original",
    "reconstructed_image": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/image",
    "spectrum_image": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/spectrum",
    "mask_image": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/mask",
    "download_json": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/download?format=json",
    "download_csv": "/api/results/a1b2c3d4e5f67890a1b2c3d4e5f67890/download?format=csv"
  }
}
```

**Error Responses:**
- `400 Bad Request` (`empty_file`, `invalid_image`, `unsupported_format`)
- `413 Payload Too Large` (`payload_too_large`)
- `422 Unprocessable Entity` (`invalid_parameter`, `invalid_processing_mode`)

---

## 3. Multi-Retention Experiment

### `POST /api/experiment`

Content-Type: `multipart/form-data`

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `file` | File | Yes | PNG, JPG, or JPEG image |
| `retention_percentages` | string | No | Comma-separated or JSON array of retentions (default `"1,5,10,20,40,60,80,100"`) |
| `processing_mode` | string | No | `"grayscale"` (default) or `"rgb"` |

Returns an `ExperimentResponse` containing `experiment_id`, `requested_retentions`, ordered `results` array (`CompressionResponse[]`), and report download URLs.

---

## 4. Result & Artifact Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/results/{result_id}` | Fetch stored `CompressionResponse` JSON |
| `GET` | `/api/results/{result_id}/original` | Fetch processed-domain original image (`image/png`) |
| `GET` | `/api/results/{result_id}/image` | Fetch reconstructed image (`image/png`); pass `?download=1` for attachment |
| `GET` | `/api/results/{result_id}/spectrum` | Fetch centered log-magnitude spectrum (`image/png`) |
| `GET` | `/api/results/{result_id}/mask` | Fetch centered retained-coefficient mask (`image/png`) |
| `GET` | `/api/results/{result_id}/download?format=json\|csv` | Download single-run JSON or CSV report |
| `GET` | `/api/experiments/{experiment_id}/download?format=json\|csv` | Download multi-retention JSON or CSV report |

