# Project Documentation

## 1. Project Identity

- **Title:** A Fourier Transform Approach for Efficient Digital Image Compression and Quality Evaluation
- **Subject:** Applied Mathematics Capstone
- **Stack:**
  - **Backend:** Python 3.13, FastAPI, Uvicorn, NumPy, Pillow, Matplotlib, Pydantic v2
  - **Frontend:** React 18, TypeScript, Vite, Recharts, Lucide Icons

---

## 2. Problem Statement & Objectives

Digital images require substantial storage and bandwidth, while purely heuristic lossy methods often obscure the mathematical guarantees behind frequency-domain energy compaction.

### Objectives
1. Implement an exact 2D Discrete Fourier Transform (`fft2` / `ifft2`) image compression system in Python using magnitude-based coefficient selection.
2. Preserve Hermitian conjugate symmetry during coefficient masking so inverse reconstructions remain real-valued without complex distortion.
3. Verify energy conservation numerically via Parseval's identity ($1/(MN)$ normalization for NumPy's unnormalized forward FFT) and evaluate distortion via MSE and PSNR.
4. Expose the scientific engine through a clean white-and-sky-blue web dashboard supporting both the **Primary Capstone Sample** (original PowerPoint Red Admiral butterfly) and **arbitrary user-uploaded PNG/JPEG images**.

---

## 3. Scope & System Architecture

The repository strictly separates the Python scientific backend from the React frontend with **no external database**:

- **Backend (`backend/app/`):**
  - `algorithms/fourier.py`: Vectorized conjugate-orbit partitioning (`build_conjugate_symmetric_mask`), `fft2`/`fftshift`/`ifftshift`/`ifft2`, and `log1p(|F_shifted|)` calculation.
  - `evaluation/metrics.py`: Unclipped `float64` `[0, 255]` MSE/PSNR (handling `MSE == 0` as `+∞`), independent Parseval energy verification, spectral energy retention %, and coefficient reduction ratios.
  - `visualization/renderers.py`: Clipped `uint8` PNG generation (strictly after evaluation), `inferno` colormapped log-spectrum rendering, and binary conjugate-symmetric mask PNGs.
  - `services/image_io.py`: Content-based Pillow verification, decompression-bomb guard, EXIF orientation normalization (`ImageOps.exif_transpose`), byte/dimension checks, and `grayscale` (default) / `rgb` (optional) array conversion.
  - `services/storage_service.py`: Thread-safe bounded TTL cache in `backend/outputs/` with strict 32-char hex UUID path validation.
  - `services/compression_service.py`: Sequential `time.perf_counter()` timing and JSON/CSV report generation without local path leakage.
  - `api/routes/`: `/api/health`, `/api/compress`, `/api/experiment`, and `/api/results/*` & `/api/experiments/*` artifact/report routes.
- **Frontend (`frontend/src/`):**
  - `services/apiClient.ts`: Centralized typed HTTP client reading `VITE_API_BASE_URL` with timeout and structured error parsing.
  - `utils/primarySample.ts`: Loads `frontend/public/sample-images/ppt-primary-butterfly.jpg` (`370 × 264` JPEG) as a real `File` so it passes through the exact backend pipeline.
  - `pages/`: `DashboardPage`, `CompressionPage`, `FourierAnalysisPage`, `EvaluationPage`, `ResultsGraphsPage`, and `HistoryPage`, styled with a white and sky-blue design system (`index.css`).

---

## 4. Processing Workflow & Multi-Image Support

1. **Image Selection:** Users start with the **Primary Capstone Sample** (`ppt-primary-butterfly.jpg`) or upload any PNG/JPEG via drag-and-drop or file browser (**Uploaded Image**). Switching images clears stale results immediately.
2. **Backend Validation & Transform:** The backend validates raw bytes, preserves original dimensions and aspect ratio (no forced resizing), applies EXIF orientation, converts to `float64` grayscale (default) or RGB, and executes `fft2` → `fftshift` → conjugate-symmetric magnitude masking → `ifftshift` → `ifft2`.
3. **Evaluation & Visualization:** Computes MSE, PSNR, Parseval errors, imaginary residual, coefficient reduction ratio, spectral energy retention, and stage timings; renders PNGs and serves live Recharts curves and JSON/CSV downloads.
