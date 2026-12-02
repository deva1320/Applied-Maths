# Numerical Discrepancy Investigation Report: Original PPT vs. Current Application

**Project:** A Fourier Transform Approach for Efficient Digital Image Compression and Quality Evaluation  
**Date:** 2026-12-02  
**Status:** Investigation Complete (Existing Mathematical Engine Preserved Unchanged)

---

## 1. Executive Summary & Root Cause

Comparing the original Applied Mathematics PowerPoint results ([CAPSTONE PPT APPLIED MATHS.pptx](file:///C:/Users/DEVA%20CHARY/OneDrive/Desktop/CAPSTONE%20PPT%20APPLIED%20MATHS.pptx), Slides 5 & 8) against the current application outputs (`Butterfly_fourier_report*.json` on `Butterfly.jpg`, $2048 \times 2048$) shows substantially lower MSE and higher PSNR in the current application:

| Retention | Original PPT MSE | Original PPT PSNR | Current App MSE (`Butterfly.jpg`) | Current App PSNR (`Butterfly.jpg`) |
|---:|---:|---:|---:|---:|
| 1% | 425.1060 | 21.85 dB | 243.1691 | 24.27 dB |
| 5% | 173.6234 | 25.73 dB | 107.5165 | 27.82 dB |
| 10% | 105.1210 | 27.91 dB | 64.5182 | 30.03 dB |
| 20% | 57.8087 | 30.51 dB | 29.1106 | 33.49 dB |

### Primary Root Cause (~98–99% of the Observed Discrepancy)

**The original PPT experiment and the current application runs did NOT use the same input image or spatial resolution:**

1. **Original PPT Image:** Inspection of Slide 5 (`ppt/media/image3.jpeg`) and Slide 8 terminal screenshots (`ppt/media/image14.png`, `ppt/media/image15.png`) in `CAPSTONE PPT APPLIED MATHS.pptx` proves the PPT script processed a **$370 \times 264$ (97,680-pixel) photograph of a Red Admiral butterfly** (*Vanessa atalanta* on leaves/flower), with `float32` spatial energy `1.5836623e+09` and 1% compression ratio `99.98` ($97{,}680 / 977 = 99.9795$).
2. **Current Application Image:** The four JSON reports (`Butterfly_fourier_report*.json`) processed `Butterfly.jpg` ($2048 \times 2048 = 4{,}194{,}304$ pixels, `614,819` bytes), a **different photograph of a Leopard Lacewing butterfly** with a wide, smooth out-of-focus bokeh background and `float64` spatial energy `9.8763465e+10` (**62.36× higher total energy** and **42.94× more pixels**).
3. **Why `Butterfly.jpg` ($2048 \times 2048$) Achieves Lower MSE / Higher PSNR at Equal Retention %:**  
   Because `Butterfly.jpg` has $42.94\times$ more pixels and smooth out-of-focus background gradients, **98.967%** of its total spectral energy is already concentrated in the top **1%** (`41,943`) of Fourier coefficients. In contrast, the compact $370 \times 264$ Red Admiral image packs dense foliage and wing edges across only `97,680` pixels, leaving a larger fraction of signal variance outside the top 1%–20% of coefficients.

### Controlled Cross-Check Using the PPT's Embedded Image (`image3.jpeg`, $370 \times 264$)

Running the PPT's own embedded butterfly image (`image3.jpeg`, $370 \times 264$) through the **unmodified current application engine** yields:

| Retention | Original PPT | Current App on PPT `image3.jpeg` | Residual Difference ($\Delta\text{PSNR}$) |
|---:|---:|---:|---:|
| 1% | 425.1060 (21.85 dB) | 421.0311 (21.89 dB) | +0.04 dB |
| 5% | 173.6234 (25.73 dB) | 171.7146 (25.78 dB) | +0.05 dB |
| 10% | 105.1210 (27.91 dB) | 103.9297 (27.96 dB) | +0.05 dB |
| 20% | 57.8087 (30.51 dB) | 57.1300 (30.56 dB) | +0.05 dB |

The remaining **~0.04–0.05 dB (~1.0% MSE)** gap on `image3.jpeg` matches PowerPoint's lossy JPEG recompression when embedding `image3.jpeg` into the `.pptx` archive (embedded spatial energy is `1.5826572e+09` vs. `1.5836623e+09` in the original PPT screenshot—a 0.06% reduction in high-frequency energy).

---

## 2. Factor-by-Factor Technical Investigation

All controlled experiments below were executed against `Butterfly.jpg` ($2048 \times 2048$) and `image3.jpeg` ($370 \times 264$) without modifying the existing mathematical engine.

### 2.1 Grayscale Conversion Implementation
- **Application:** `PIL.Image.convert("L")` applies ITU-R BT.601 weights ($0.299R + 0.587G + 0.114B$), rounds to `uint8`, and casts to `float64`.
- **PPT:** Slide 4 specifies OpenCV (`cv2`), whose `BGR2GRAY` uses the same BT.601 luminance formula.
- **Measured Impact on `Butterfly.jpg` ($2048 \times 2048$):**

| Grayscale Method | 1% MSE / PSNR | 5% MSE / PSNR | 10% MSE / PSNR | 20% MSE / PSNR |
|---|---:|---:|---:|---:|
| `PIL.convert("L")` (Current App) | 243.1691 / 24.27 dB | 107.5165 / 27.82 dB | 64.5182 / 30.03 dB | 29.1106 / 33.49 dB |
| Exact `float64` BT.601 | 243.1608 / 24.27 dB | 107.5136 / 27.82 dB | 64.5204 / 30.03 dB | 29.1144 / 33.49 dB |
| `float64` BT.709 | 243.4444 / 24.27 dB | 108.0598 / 27.79 dB | 64.9111 / 30.01 dB | 29.3028 / 33.46 dB |
| Unweighted `(R+G+B)/3` | 245.7670 / 24.23 dB | 106.8310 / 27.84 dB | 63.8288 / 30.08 dB | 28.7634 / 33.54 dB |

- **Conclusion:** Grayscale conversion accounts for **< 0.01 MSE** between `PIL.convert("L")` and `float64` BT.601 (and at most ~0.05 dB even vs. unweighted mean). On `image3.jpeg`, `PIL.convert("L")` gives spatial energy `1.5827e+09`, matching the PPT's `1.5837e+09`, whereas unweighted mean drops energy to `1.2776e+09`. Thus both used BT.601 grayscale.

### 2.2 Image Normalization, Intensity Scaling & Floating-Point Precision
- **Intensity Scale:** Both PPT and current application operate on `[0, 255]` intensities with `MAX_I = 255` in PSNR.
- **Precision (`float32` vs. `float64`):**  
  Slide 8 (`image14.png`) reports:
  - `Spatial Domain Energy: 1.5836623e+09`
  - `Frequency Domain Energy: 1.5836622e+09`
  - `Energy Difference: 128.0`  
  In IEEE 754 `float32`, numbers near $1.58 \times 10^9 \approx 2^{30.56}$ have a unit in the last place (ULP) of $2^{30 - 23} = 128.0$. Reproducing `image3.jpeg` in `float32`/`complex64` yielded **`diff = 128.0000`** (`1.5826572e+09` vs. `1.5826570e+09`), confirming the PPT script used `float32` precision. By contrast, the current application uses `float64`/`complex128`, achieving `diff = 0.0` (`rel = 0.0`) on `image3.jpeg` and `diff = 1.5259e-05` (`rel = 1.545e-16`) on `Butterfly.jpg`.

### 2.3 Fourier Coefficient Selection & Ranking
- **Current Application:** Uses magnitude/energy-based ranking (`|F[u, v]|`) grouped by conjugate orbits with deterministic row-major tie-breaking.
- **Ruled-Out Hypothesis (Radial Low-Pass Mask):** A purely circular radial low-pass filter keeping the lowest $r\%$ frequencies by Euclidean radius around DC was tested and rejected:
  - On `image3.jpeg`: 1% radial LP gives **MSE = 509.40 (21.06 dB)**, 20% gives **MSE = 79.36 (29.13 dB)** — substantially worse than the PPT's `425.11` and `57.81`.
  - On `Butterfly.jpg`: 1% radial LP gives **MSE = 287.67 (23.54 dB)**, 20% gives **MSE = 48.13 (31.31 dB)**.
- **Conclusion:** Both the PPT and current application use **magnitude/energy-based selection**, not radial low-pass filtering.

### 2.4 Conjugate Symmetry Handling
- **Current Application:** `build_conjugate_symmetric_mask` pairs every non-self-conjugate frequency $(u, v)$ with $((-u) \bmod M, (-v) \bmod N)$ and keeps self-conjugate frequencies intact (`is_conjugate_symmetric_mask == True` always). Measured `max_imag_residual` on `Butterfly.jpg` is `7.89e-14` to `8.66e-14`.
- **Naive `np.percentile` or Unpaired Top-K (`argpartition`):** Controlled tests showed that naive thresholding breaks conjugate symmetry whenever boundary magnitudes suffer tiny `1e-15` floating-point differences:
  - `Butterfly.jpg` at 5% (`np.percentile`): `sym = False`, `max_imag_residual = 1.78e-02`
  - `Butterfly.jpg` at 10% (`argpartition`): `sym = False`, `max_imag_residual = 1.17e-02`
  - `Butterfly.jpg` at 20% (`np.percentile` & `argpartition`): `sym = False`, `max_imag_residual = 7.19e-03`
  - `image3.jpeg` at 10% (`np.percentile`): `sym = False`, `max_imag_residual = 9.05e-02`
- **Impact on MSE:** Breaking symmetry changes MSE by `< 0.0006` (`107.5160` vs. `107.5165`), so it does not explain the PPT vs. app discrepancy, but the current application's orbit pairing prevents complex leakage into the spatial reconstruction.

### 2.5 Retained Coefficient Counting
- **PPT (`image15.png`):** At 1% on $370 \times 264 = 97{,}680$ pixels, `Compression Ratio = 99.98` ($97{,}680 / 977 = 99.9795$).
- **Current App:**
  - On `image3.jpeg` ($370 \times 264$): retains `977` coefficients at 1% (`ratio = 99.98`), `4,885` at 5% (`20.00`), `9,769` at 10% (`10.00`), `19,536` at 20% (`5.00`).
  - On `Butterfly.jpg` ($2048 \times 2048$): retains `41,943` (`100.00`), `209,715` (`20.00`), `419,431` (`10.00`), `838,862` (`5.00`).
- **Conclusion:** Retained counts match within 0–1 conjugate coefficient (`<= 0.0001%` difference), having negligible impact on MSE/PSNR.

### 2.6 Inverse FFT Implementation, 2.7 Image Clipping/Rounding & 2.8 MSE/PSNR Methodology
Controlled ablation on `Butterfly.jpg` ($2048 \times 2048$) at 1%–20% retention:

| Variant | 1% MSE | 5% MSE | 10% MSE | 20% MSE |
|---|---:|---:|---:|---:|
| Unclipped `np.real(ifft2)` in `float64` (Current App) | 243.1691 | 107.5165 | 64.5182 | 29.1106 |
| Clipped `[0, 255]` `float64` before MSE | 242.3810 | 107.2757 | 64.3455 | 29.0017 |
| Clipped + `uint8` rounded before MSE | 242.4645 | 107.3578 | 64.4290 | 29.0843 |
| Naive `np.abs(ifft2)` (`np.percentile` mask) | 242.3854 | 107.2857 | 64.3697 | 29.0432 |

- **Conclusion:** Evaluating MSE after `uint8` clipping/rounding or using `np.abs(ifft2)` shifts MSE by `< 0.8` ($\sim 0.01$–$0.02\text{ dB}$) on `Butterfly.jpg` and $\sim 2.0$ ($\sim 0.02\text{ dB}$) on `image3.jpeg`. Notably, clipping actually *decreases* MSE slightly (because clamping Gibbs overshoots back into `[0, 255]` moves pixels closer to `[0, 255]` ground truth), so clipping cannot explain the PPT's *higher* MSE (`425.11` vs. `243.17`). Evaluating MSE on the unclipped `float64` IFFT output (as the current app does) is mathematically cleaner because it preserves exact Parseval error equivalence ($\text{MSE} = \frac{1}{(MN)^2} \sum |F_{\text{discarded}}|^2$).

### 2.9 Additional Methodological Differences in the PPT Output
1. **Timing Consistency Bug in PPT:** Slide 8 (`image14.png`) prints `FFT Time: 0.0569 s` and `Total Compression Time: 0.0216 s` (total time smaller than FFT time, indicating separate or misaligned timer boundaries). The current application measures all stages sequentially inside one `time.perf_counter()` block.
2. **Terminology:** The PPT labels `total / retained` as `"Compression Ratio"`; the current application labels it `"Coefficient Reduction Ratio"` so spectral sparsity is not confused with encoded binary file-size compression.

---

## 3. Recommendation: Which Methodology Should Be Standardized?

**Standardize the Current Application Methodology.** Do **not** alter the mathematical engine to chase the PPT numbers.

### Justification
1. **Same Core Algorithm, Different Test Image:** The discrepancy (`425.11 → 243.17` MSE at 1%) is overwhelmingly caused by running the pipeline on two different images (`370 × 264` Red Admiral butterfly in the PPT vs. `2048 × 2048` Leopard Lacewing `Butterfly.jpg` in the app). When tested on the PPT's embedded `370 × 264` butterfly image, the current application reproduces the PPT's MSE/PSNR curve within **0.04–0.05 dB** (explainable by PowerPoint's JPEG embedding).
2. **Superior Numerical Precision:** `float64`/`complex128` eliminates the `128.0` ULP Parseval discrepancy seen in the PPT's `float32` output, yielding relative Parseval errors of $\sim 10^{-16}$.
3. **Strict Conjugate Symmetry:** Orbit-paired coefficient selection prevents the `1e-2` imaginary residuals caused by naive `np.percentile` or unpaired top-K thresholding.
4. **Unbiased Metric & Timing Accounting:** Evaluating MSE/PSNR prior to display `uint8` clipping preserves exact spectral-error conservation, and sequential `perf_counter()` boundaries guarantee consistent stage and total timings.
5. **Clear Terminology:** Reporting *Coefficient Reduction Ratio* alongside *Energy Retention %* avoids overclaiming encoded file-size compression.

