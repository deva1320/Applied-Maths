# A Fourier Transform Approach for Efficient Digital Image Compression and Quality Evaluation

Applied Mathematics Capstone Project featuring a **Python / FastAPI** scientific computing backend and a **React / TypeScript / Vite** white-and-sky-blue interactive scientific dashboard.

---

## Key Features

- **Primary Capstone Demonstration Sample:** Includes the exact Red Admiral butterfly image (`370 × 264` JPEG) extracted from the capstone PowerPoint presentation at `frontend/public/sample-images/ppt-primary-butterfly.jpg`, ready for immediate compression and 8-level rate-distortion sweeps via **Use Primary Sample**.
- **Arbitrary Image Support:** Drag-and-drop, browse, or replace **any valid PNG, JPG, or JPEG** image (any valid dimensions up to `4096 × 4096`), validated server-side by decoded image content with automatic EXIF orientation handling and clear **Primary Capstone Sample** vs. **Uploaded Image** labeling.
- **Mathematically Rigorous 2D FFT Pipeline:** `numpy.fft.fft2` → `fftshift` → deterministic magnitude-ranked **conjugate-symmetric** orbit retention → `ifftshift` → `ifft2`, guaranteeing real-valued reconstructions (`max_imag_residual ~ 1e-13`).
- **Quantitative Quality & Energy Verification:** Computes unclipped `float64` `[0, 255]` MSE and PSNR, independent Parseval energy conservation checks ($1/(MN)$ normalization), spectral energy retention %, and sequential `time.perf_counter()` stage timings.
- **Interactive Visualization & Exports:** Side-by-side and split-slider image comparisons, centered `log1p(|F_shifted|)` spectra, binary conjugate-symmetric masks, live Recharts graphs (`1%, 5%, 10%, 20%, 40%, 60%, 80%, 100%`), and downloadable PNG, JSON, and CSV reports.

---

## Technology Stack

- **Backend:** Python 3.11+ (tested on 3.13.7), FastAPI, Uvicorn, NumPy, Pillow, Matplotlib, Pydantic v2, pytest, httpx
- **Frontend:** React 18, TypeScript, Vite, Recharts, Lucide React

---

## Folder Structure

```text
├── backend/
│   ├── app/
│   │   ├── algorithms/       # 2D FFT, fftshift/ifftshift/ifft2, conjugate-orbit masking
│   │   ├── api/routes/       # /api/health, /api/compress, /api/experiment, /api/results/*
│   │   ├── core/             # Config, exceptions, logging
│   │   ├── evaluation/       # MSE, PSNR, Parseval check, coefficient reduction metrics
│   │   ├── schemas/          # Pydantic response models
│   │   ├── services/         # Image decoding/validation, TTL temp storage, orchestration
│   │   ├── visualization/    # Display PNG, log1p spectrum, binary mask renderers
│   │   └── main.py
│   ├── outputs/              # Temporary artifact cache (auto-cleaned)
│   ├── tests/                # Algorithm unit tests & FastAPI integration tests
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/sample-images/ppt-primary-butterfly.jpg
│   ├── src/
│   │   ├── components/       # SidebarNav, ImageDropzone, ImageComparison, MetricCard, StatusBanner
│   │   ├── hooks/            # Browser sessionStorage history hook
│   │   ├── pages/            # Dashboard, Compression, Fourier Analysis, Evaluation, Results & Graphs, History
│   │   ├── services/         # Typed REST client using VITE_API_BASE_URL
│   │   ├── types/            # TypeScript schema interfaces
│   │   ├── utils/            # Formatters and primary sample loader
│   │   ├── App.tsx
│   │   ├── index.css         # White & sky-blue scientific design system
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── IMPLEMENTATION_REPORT.md
│   ├── MATHEMATICAL_BACKGROUND.md
│   ├── PPT_VS_APP_COMPARISON_REPORT.md
│   ├── PROJECT_DOCUMENTATION.md
│   └── TEST_REPORT.md
├── .gitignore
└── README.md
```

---

## Installation & Startup (Two Terminals)

### Prerequisites
- Python 3.11+
- Node.js 18+ and npm

### Terminal 1 — Backend (FastAPI + Uvicorn)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # Optional
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- **Backend API Base URL:** `http://127.0.0.1:8000`
- **Health Check URL:** `http://127.0.0.1:8000/api/health`
- **OpenAPI Docs:** `http://127.0.0.1:8000/docs`

### Terminal 2 — Frontend (React + Vite)

```powershell
cd frontend
npm install
Copy-Item .env.example .env   # Optional: sets VITE_API_BASE_URL=http://127.0.0.1:8000
npm run dev
```

- **Frontend URL:** `http://127.0.0.1:5173`

---

## Production Deployment

A `render.yaml` blueprint (for Render) and `backend/Procfile` (for Railway / Render / Heroku) are included:

1. **Backend Web Service (`backend/`):**
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT` (or `python -m app.main`)
   - **Health Check Path:** `/api/health` (root `/` also returns `200 OK`)
   - **Environment Variable:** `CORS_ORIGINS=https://<your-frontend-domain>` (comma-separated, no trailing slash required)
2. **Frontend Static Site (`frontend/` — Vercel / Netlify / Render Static):**
   - **Build Command:** `npm ci && npm run build`
   - **Publish / Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_BASE_URL=https://<your-backend-domain>` (no trailing slash)

---

## Using the Primary PPT Sample & Arbitrary Images

1. **Primary Capstone Sample:** On startup, the application automatically loads `ppt-primary-butterfly.jpg` (`370 × 264` JPEG — the original Red Admiral butterfly from the PowerPoint presentation). Click **Run Compression** or **Run Experiment** directly, or click **Use Primary Sample** anytime to return to it.
2. **Uploading Your Own Image:** On the **Image Compression** page, drag and drop or browse any valid `.png`, `.jpg`, or `.jpeg` image. Switching images clears stale results automatically so metrics and graphs always match the active image.

---

## Testing Commands

### Backend (`pytest`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend (`tsc` & `vite build`)
```powershell
cd frontend
npm run typecheck
npm run build
```

---

## Known Limitations

- **Coefficient Reduction vs. File Size Compression:** Reported reduction ratios (`total / retained`) measure discarded Fourier coefficients, not encoded sparse binary file sizes.
- **Session-Local History:** Experiment history is stored in browser `sessionStorage` without a cloud or persistent database; server artifacts in `backend/outputs/` are temporary with a 1-hour TTL.
- **Browser Automation Check:** Headless Chrome DevTools MCP could not attach locally because Chrome remote debugging (`chrome://inspect/#remote-debugging`) is disabled in this environment; all frontend/backend integration checks were verified via Vite + FastAPI HTTP/proxy round-trips and TypeScript/Vite production builds.

---

## Documentation

- [Project Documentation](docs/PROJECT_DOCUMENTATION.md)
- [Mathematical Background](docs/MATHEMATICAL_BACKGROUND.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Implementation Report](docs/IMPLEMENTATION_REPORT.md)
- [Test Report](docs/TEST_REPORT.md)
- [PPT vs. App Comparison Report](docs/PPT_VS_APP_COMPARISON_REPORT.md)
