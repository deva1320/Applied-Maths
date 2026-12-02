# Mathematical Background

## 1. Two-Dimensional Discrete Fourier Transform (2D DFT)

Given a real-valued spatial image $I(x, y)$ of dimensions $M \times N$ represented in `float64` on the intensity scale $[0, 255]$, NumPy's `numpy.fft.fft2` computes the **unnormalized forward 2D DFT**:

$$F(u, v) = \sum_{x=0}^{M-1} \sum_{y=0}^{N-1} I(x, y)\, e^{-i 2\pi \left(\frac{ux}{M} + \frac{vy}{N}\right)}$$

for $u \in \{0, \dots, M-1\}$ and $v \in \{0, \dots, N-1\}$.

The inverse transform `numpy.fft.ifft2` applies the $1 / (MN)$ normalization factor:

$$I(x, y) = \frac{1}{MN} \sum_{u=0}^{M-1} \sum_{v=0}^{N-1} F(u, v)\, e^{+i 2\pi \left(\frac{ux}{M} + \frac{vy}{N}\right)}$$

For centered spectrum visualization, `numpy.fft.fftshift` shifts the zero-frequency (DC) component $F(0, 0)$ to the array center $(\lfloor M/2 \rfloor, \lfloor N/2 \rfloor)$, and `numpy.fft.ifftshift` restores the original unshifted layout prior to `ifft2`. The displayed spectrum uses the numerically safe log-magnitude transform:

$$S(u, v) = \ln(1 + |F_{\text{shifted}}(u, v)|) = \operatorname{log1p}(|F_{\text{shifted}}(u, v)|)$$

---

## 2. Energy-Based Coefficient Retention & Conjugate Symmetry

### Conjugate Symmetry Property

Because $I(x, y) \in \mathbb{R}$, its 2D DFT satisfies Hermitian conjugate symmetry:

$$F(u, v) = \overline{F((-u) \bmod M,\ (-v) \bmod N)}$$

Fixed points of the involution $(u, v) \mapsto ((-u) \bmod M,\ (-v) \bmod N)$ are **self-conjugate** frequencies:
- $(0, 0)$ for all $M, N$
- $(M/2, 0)$ if $M$ is even
- $(0, N/2)$ if $N$ is even
- $(M/2, N/2)$ if both $M$ and $N$ are even

All remaining frequencies partition into disjoint 2-element conjugate pairs.

### Deterministic Orbit Selection

1. The $M \times N$ coefficient grid is partitioned into canonical conjugate orbits (size 1 for self-conjugate points, size 2 for conjugate pairs).
2. Each orbit $O$ is assigned its magnitude $m(O) = \max_{(u,v)\in O} |F(u, v)|$.
3. Orbits are ranked deterministically in descending order of $m(O)$, breaking exact ties by ascending row-major canonical index $u \cdot N + v$.
4. Orbits are accumulated until the retained coefficient count is closest to `round(M * N * r / 100)` (always retaining at least 1 coefficient and keeping all coefficients when $r = 100\%$).

Because complete conjugate orbits are selected together, the masked spectrum remains conjugate-symmetric, guaranteeing that the reconstructed spatial image is real-valued apart from floating-point roundoff ($\sim 10^{-13}$ to $10^{-15}$).

> **Important Distinction:** Selecting coefficients by largest magnitude $|F(u, v)|$ is **energy-based** selection, not high-pass filtering. In natural images, low-frequency terms typically carry the largest magnitudes and are preferentially retained.

---

## 3. Compression Terminology

Let $N_{\text{total}}$ be the total number of Fourier coefficients ($M \cdot N$ in grayscale, $3MN$ in RGB) and $N_{\text{kept}}$ be the actual retained count:

- **Coefficient Retention (%)** $= 100 \times \frac{N_{\text{kept}}}{N_{\text{total}}}$
- **Coefficient Reduction Ratio** $= \frac{N_{\text{total}}}{N_{\text{kept}}}$
- **Coefficient Reduction (%)** $= 100 \times \left(1 - \frac{N_{\text{kept}}}{N_{\text{total}}}\right)$
- **Spectral Energy Retention (%)** $= 100 \times \frac{\sum |F_{\text{kept}}(u,v)|^2}{\sum |F(u,v)|^2}$

Coefficient reduction ratios describe spectral sparsity, not encoded binary file-size compression (which would additionally require storing sparse coordinates, complex values, and metadata).

---

## 4. Image Quality Metrics

Quality metrics are evaluated between the `float64` source array $I \in [0, 255]$ and the unclipped `float64` real inverse-FFT output $R = \operatorname{Re}(\operatorname{ifft2}(F_{\text{kept}}))$. Display clipping to $[0, 255]$ and `uint8` rounding are performed strictly afterward for PNG export.

### Mean Squared Error (MSE)

$$\mathrm{MSE} = \frac{1}{MN} \sum_{x=0}^{M-1} \sum_{y=0}^{N-1} \big(I(x, y) - R(x, y)\big)^2$$

(In optional RGB mode, the mean is taken over all $3MN$ channel elements.)

### Peak Signal-to-Noise Ratio (PSNR)

$$\mathrm{PSNR} = 10 \log_{10}\!\left(\frac{\mathrm{MAX}_I^2}{\mathrm{MSE}}\right), \qquad \mathrm{MAX}_I = 255$$

When $\mathrm{MSE} = 0$, PSNR is explicitly handled as $+\infty$ (lossless reconstruction) in Python and serialized safely as `psnr_is_infinite: true` (`psnr_db: null`) in JSON.

---

## 5. Parseval's Energy Identity

For NumPy's unnormalized forward 2D FFT, Parseval's theorem states:

$$E_{\text{spatial}} = \sum_{x=0}^{M-1} \sum_{y=0}^{N-1} |I(x, y)|^2 = \frac{1}{MN} \sum_{u=0}^{M-1} \sum_{v=0}^{N-1} |F(u, v)|^2 = E_{\text{freq, norm}}$$

The backend computes $E_{\text{spatial}}$ and $E_{\text{freq, norm}}$ independently and checks:

$$\text{Relative Error} = \frac{|E_{\text{spatial}} - E_{\text{freq, norm}}|}{E_{\text{spatial}}} \le \varepsilon_{\text{rel}} \quad (\text{default } 10^{-10})$$

(and $|E_{\text{spatial}} - E_{\text{freq, norm}}| \le 10^{-8}$ when $E_{\text{spatial}} = 0$).

