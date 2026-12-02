# Test Report

## 1. Environment

- **OS:** Windows (`win32`)
- **Python:** 3.13.7 (`backend/.venv`)
- **Node / npm:** v24.18.1 / 11.16.0
- **Key Libraries:** NumPy 2.5.5, FastAPI 0.165.0, Pillow 12.3.0, Matplotlib 3.11.2, pytest 8.4.2, React 18.3.1, TypeScript 5.7.2, Vite 6.4.6, Recharts 2.15.x

---

## 2. Backend Automated Test Suite (`pytest`)

**Command:**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Result:** **80 passed, 0 failed** (2.12s)

### Coverage Breakdown

1. **Algorithm & Mathematical Regression Tests (`tests/test_algorithms.py` — 61 cases):**
   - Invalid retention rejection (`0`, `0.0`, `-1.0`, `-0.001`, `100.01`, `150.0`, `NaN`, `Inf`, `bool`), zero-division guard, non-finite array rejection.
   - 100% retention identity reconstruction across square, odd, even, and rectangular dimensions within `atol=1e-10`.
   - Exact conjugate-symmetry preservation (`is_conjugate_symmetric_mask` and `max_imag_residual < 1e-10`) across 5 shapes × 5 retention levels.
   - Deterministic tie-breaking on uniform-magnitude 2D impulse spectrum; high-energy vs. high-frequency validation on low-frequency cosine wave (`MSE < 1e-10` at 1%).
   - Constant, all-zero (`MSE == 0.0`, `PSNR == inf`), black-and-white binary, very small (`1x1`, `2x2`, `3x2`, `2x3`), odd rectangular (`73x29`), and 3-channel RGB images.
   - Full 8-level sweep (`1, 5, 10, 20, 40, 60, 80, 100%`) verifying monotonic non-increasing MSE, exact conjugate symmetry, and Parseval conservation.
   - Hand-verified MSE/PSNR formulas, Parseval $1/(MN)$ normalization across odd/even dimensions, and safe `log1p(|F|)` on zero spectrum.

2. **FastAPI Integration & Upload Validation Tests (`tests/test_api.py` — 19 cases):**
   - `GET /api/health` runtime versions and limits.
   - `POST /api/compress` valid PNG and JPEG uploads in `grayscale` and `rgb` modes; `total_processing_time_ms >= sum(stage_timings)`; lossless 100% infinite PSNR JSON safety (`psnr_db: null`, `psnr_is_infinite: true`).
   - Rejection of disguised non-image files (`400 invalid_image`), unsupported formats like GIF (`400 unsupported_format`), empty files (`400 empty_file`), oversized payloads (`413`), oversized pixel dimensions (`413`), and invalid retention values (`422`).
   - EXIF orientation (`Orientation = 6`) rotation verified (`40x24` → `24x40`).
   - Arbitrary odd & rectangular aspect ratios (`53x31`, `80x45`, `37x50`) verified end-to-end.
   - `POST /api/experiment` 8-level sweep (`1,5,10,20,40,60,80,100`), PNG artifact endpoints (`/original`, `/image`, `/spectrum`, `/mask`), JSON/CSV report downloads (no local paths leaked), and `404` on missing/path-traversal IDs.

---

## 3. Frontend Typecheck, Build & Theme Checks

**Commands:**
```powershell
Select-String -Path "frontend\src\**\*.tsx","frontend\src\*.css" -Pattern "#070d18|#0d1526|#111d34|#040811|#94a3b8|#f1f5f9"
cd frontend
npm run typecheck
npm run build
```

**Results:**
- **Dark-Theme Sweep:** Zero leftover dark-theme backgrounds or text colors (`#F1F5F9` appears only as `--bg-image-stage: #F1F5F9` neutral light image backdrop).
- **TypeScript (`tsc -b --noEmit`):** Passed with **0 errors**.
- **Production Build (`vite build`):** Built cleanly into `frontend/dist/` in **8.60s**.

---

## 4. Live Multi-Image 8-Level Experiments (`http://127.0.0.1:5173/api/experiment`)

Executed via live Vite `/api` proxy → FastAPI backend across `1%, 5%, 10%, 20%, 40%, 60%, 80%, 100%` (grayscale):

### 4.1 Primary PPT Butterfly (`ppt-primary-butterfly.jpg`, `370 × 264` JPEG, 26,718 B)
| Retention | Kept / Total Coeffs | Coeff Reduction Ratio | Energy Retained | MSE | PSNR | Parseval Rel Error |
|---:|---:|---:|---:|---:|---:|---:|
| 1% | 977 / 97,680 | 99.98× | 97.401% | 421.0311 | 21.89 dB | `0.00e+00` |
| 5% | 4,885 / 97,680 | 20.00× | 98.940% | 171.7146 | 25.78 dB | `0.00e+00` |
| 10% | 9,769 / 97,680 | 10.00× | 99.359% | 103.9297 | 27.96 dB | `0.00e+00` |
| 20% | 19,536 / 97,680 | 5.00× | 99.647% | 57.1300 | 30.56 dB | `0.00e+00` |
| 40% | 39,072 / 97,680 | 2.50× | 99.858% | 23.0089 | 34.51 dB | `0.00e+00` |
| 60% | 58,608 / 97,680 | 1.67× | 99.948% | 8.4588 | 38.86 dB | `0.00e+00` |
| 80% | 78,145 / 97,680 | 1.25× | 99.989% | 1.8321 | 45.50 dB | `0.00e+00` |
| 100% | 97,680 / 97,680 | 1.00× | 100.000% | 0.0000 | 317.54 dB | `0.00e+00` |

### 4.2 High-Resolution `Butterfly.jpg` (`2048 × 2048` JPEG, 614,819 B)
- **1%:** `41,943 / 4,194,304` (`100.00×`), Energy `98.967%`, MSE `243.1691`, PSNR `24.27 dB`, Parseval rel error `1.54e-16`
- **5%:** `209,715 / 4,194,304` (`20.00×`), Energy `99.543%`, MSE `107.5165`, PSNR `27.82 dB`
- **10%:** `419,431 / 4,194,304` (`10.00×`), Energy `99.726%`, MSE `64.5182`, PSNR `30.03 dB`
- **20%:** `838,862 / 4,194,304` (`5.00×`), Energy `99.876%`, MSE `29.1106`, PSNR `33.49 dB`
- **40%–100%:** MSE drops monotonically `7.0293 → 1.8064 → 0.3134 → 0.0000` (PSNR `39.66 → 45.56 → 53.17 → 323.33 dB`).

### 4.3 Odd Rectangular Synthetic PNG (`321 × 197` PNG)
- **1%–100%:** MSE drops monotonically `7.5476 → 0.5306 → 0.1856 → 0.0939 → 0.0398 → 0.0151 → 0.0034 → 0.0000` (PSNR `39.35 → 50.88 → 55.44 → 58.41 → 62.13 → 66.35 → 72.82 → 310.51 dB`), Parseval relative error `0.00e+00` on all 8 passes, `max_imag_residual <= 2.86e-13`.

### Known Environment Limitation
- Automated headless Chrome DevTools inspection (`chrome_devtools` MCP) could not attach because Chrome remote debugging (`DevToolsActivePort` via `chrome://inspect/#remote-debugging`) is not enabled in the local environment. Live API/proxy round-trips, asset serving, JSON/CSV downloads, dark-color audit, TypeScript typecheck, and Vite production build all passed.
