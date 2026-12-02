import { ArrowRight, Info } from "lucide-react";
import type { CompressionResult, ImageSourceKind, PageId } from "../types/fourier";
import { resolveApiUrl } from "../services/apiClient";
import { formatNumber, formatScientific } from "../utils/formatters";
import { MetricCard } from "../components/MetricCard";
import { StatusBanner } from "../components/StatusBanner";

interface FourierAnalysisPageProps {
  result: CompressionResult | null;
  resultSourceKind: ImageSourceKind | null;
  onNavigate: (page: PageId) => void;
}

export function FourierAnalysisPage({
  result,
  resultSourceKind,
  onNavigate,
}: FourierAnalysisPageProps) {
  if (!result) {
    return (
      <div className="stack-lg">
        <StatusBanner
          variant="info"
          message="No compression result is loaded yet. Run an image compression first to inspect its grayscale spatial image, centered Fourier log-magnitude spectrum, and conjugate-symmetric retention mask."
        />
        <div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate("compression")}
          >
            Go to Image Compression <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <div className="card" style={{ padding: "14px 18px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span className="mono" style={{ fontWeight: 700 }}>
              {result.input_metadata.filename}
            </span>
            {resultSourceKind && (
              <span className={`badge ${resultSourceKind === "primary" ? "info" : "neutral"}`}>
                {resultSourceKind === "primary" ? "Primary Capstone Sample" : "Uploaded Image"}
              </span>
            )}
            <span className="mono" style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
              {result.input_metadata.width} × {result.input_metadata.height} px ·{" "}
              {result.input_metadata.processing_mode.toUpperCase()} ·{" "}
              {formatNumber(result.compression.actual_retention_pct, 3)}% retained
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate("evaluation")}
          >
            Math Evaluation <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <div className="grid-4">
        <MetricCard
          label="Total Fourier Coefficients"
          value={result.compression.total_coefficients.toLocaleString()}
          note={`${result.input_metadata.width} × ${result.input_metadata.height} × ${result.input_metadata.channels_processed} ch`}
        />
        <MetricCard
          label="Retained Coefficients"
          value={result.compression.retained_coefficients.toLocaleString()}
          note={`${formatNumber(result.compression.actual_retention_pct, 3)}% of spectrum`}
        />
        <MetricCard
          label="Spectral Energy Retained"
          value={`${formatNumber(result.compression.energy_retention_pct, 3)}%`}
          note="Energy retention ≠ coefficient count %"
        />
        <MetricCard
          label="Max Imaginary Residual"
          value={formatScientific(result.quality.max_imag_residual, 2)}
          note="Near zero confirms conjugate symmetry"
          badge={<span className="badge success">REAL-VALUED</span>}
        />
      </div>

      <div className="grid-3">
        <div className="image-frame">
          <div className="image-frame-header">
            <span>Original Processed Image</span>
            <span className="mono" style={{ color: "var(--text-muted)", fontWeight: 500 }}>
              {result.input_metadata.processing_mode.toUpperCase()} ·{" "}
              {result.input_metadata.width}×{result.input_metadata.height}
            </span>
          </div>
          <div className="image-stage">
            <img
              src={resolveApiUrl(result.urls.original_image)}
              alt="Processed original spatial image"
            />
          </div>
        </div>

        <div className="image-frame">
          <div className="image-frame-header">
            <span>Centered Fourier Log-Magnitude Spectrum</span>
            <span className="badge info">log(1 + |F_shifted|)</span>
          </div>
          <div className="image-stage">
            <img
              src={resolveApiUrl(result.urls.spectrum_image)}
              alt="Centered 2D Fourier log-magnitude spectrum"
            />
          </div>
        </div>

        <div className="image-frame">
          <div className="image-frame-header">
            <span>Conjugate-Symmetric Retention Mask</span>
            <span className="mono" style={{ color: "var(--text-muted)", fontWeight: 500 }}>
              {result.compression.retained_coefficients.toLocaleString()} kept
            </span>
          </div>
          <div className="image-stage">
            <img
              src={resolveApiUrl(result.urls.mask_image)}
              alt="Centered binary mask of retained Fourier coefficients"
            />
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card stack-sm">
          <h2 className="card-title">Frequency-Domain Visualization &amp; Log Scaling</h2>
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            The 2D forward DFT (<span className="mono">numpy.fft.fft2</span>) transforms spatial
            intensities <span className="mono">I(x, y)</span> into complex coefficients{" "}
            <span className="mono">F(u, v)</span>. Shifting with{" "}
            <span className="mono">fftshift</span> places the zero-frequency DC peak at the center,
            and <span className="mono">log1p(|F_shifted|)</span> compresses the wide magnitude
            dynamic range so both low-frequency peaks and high-frequency edge structure remain
            visible.
          </p>
        </div>

        <div className="card stack-sm">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Info size={16} style={{ color: "var(--accent)" }} />
            <h2 className="card-title">Magnitude Selection &amp; Conjugate Symmetry</h2>
          </div>
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            Coefficients are ranked by magnitude <span className="mono">|F(u, v)|</span> (retaining
            the highest-energy terms rather than blindly filtering high frequencies) and paired in
            conjugate-symmetric orbits{" "}
            <span className="mono">F(u, v) = conj(F(-u mod M, -v mod N))</span>, ensuring a
            real-valued inverse FFT (observed residual{" "}
            <span className="mono">{formatScientific(result.quality.max_imag_residual, 2)}</span>).
          </p>
        </div>
      </div>
    </div>
  );
}
