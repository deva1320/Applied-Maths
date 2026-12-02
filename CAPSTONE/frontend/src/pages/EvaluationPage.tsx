import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import type { CompressionResult, ImageSourceKind, PageId } from "../types/fourier";
import { formatMs, formatNumber, formatScientific } from "../utils/formatters";
import { MetricCard } from "../components/MetricCard";
import { StatusBanner } from "../components/StatusBanner";

interface EvaluationPageProps {
  result: CompressionResult | null;
  resultSourceKind: ImageSourceKind | null;
  onNavigate: (page: PageId) => void;
}

export function EvaluationPage({
  result,
  resultSourceKind,
  onNavigate,
}: EvaluationPageProps) {
  if (!result) {
    return (
      <div className="stack-lg">
        <StatusBanner
          variant="info"
          message="No compression run is currently loaded. Run an image compression to evaluate MSE, PSNR, Energy Retention, Parseval's Theorem verification, and FFT/IFFT execution times."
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

  const { quality, parseval, timings, compression } = result;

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
              {formatNumber(compression.actual_retention_pct, 3)}% retained ·{" "}
              {result.input_metadata.processing_mode.toUpperCase()}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate("results")}
          >
            Results &amp; Graphs <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <div className="grid-4">
        <MetricCard
          label="Mean Squared Error (MSE)"
          value={formatScientific(quality.mse, 4)}
          note="Float64 scale [0, 255] before PNG clipping"
        />
        <MetricCard
          label="PSNR (dB)"
          value={quality.psnr_display}
          note="MAX_I = 255 (8-bit intensity scale)"
          badge={
            quality.psnr_is_infinite ? (
              <span className="badge success">LOSSLESS</span>
            ) : undefined
          }
        />
        <MetricCard
          label="Energy & Coeff Reduction"
          value={`${formatNumber(compression.energy_retention_pct, 3)}%`}
          note={`Reduction ${formatNumber(
            compression.coefficient_reduction_ratio,
            2
          )}× (${formatNumber(compression.coefficient_reduction_pct, 2)}% discarded)`}
        />
        <MetricCard
          label="Parseval Verification"
          value={parseval.passed ? "PASSED" : "FAILED"}
          note={`Rel error ${formatScientific(parseval.relative_error, 3)}`}
          badge={
            parseval.passed ? (
              <span className="badge success">
                <CheckCircle2 size={12} /> PASS
              </span>
            ) : (
              <span className="badge error">
                <XCircle size={12} /> FAIL
              </span>
            )
          }
        />
      </div>

      <div className="grid-2">
        <div className="card stack-md">
          <h2 className="card-title">Distortion Metrics: MSE &amp; PSNR</h2>
          <div className="formula-box">
            MSE = (1 / (M · N)) · Σₓ Σᵧ (I(x, y) - R(x, y))²
            <br />
            PSNR = 10 · log₁₀(MAX_I² / MSE), MAX_I = 255
          </div>
          <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            <strong style={{ color: "var(--text-primary)" }}>Definitions:</strong>{" "}
            <span className="mono">I(x, y)</span> is the float64 source in{" "}
            <span className="mono">[0, 255]</span>; <span className="mono">R(x, y)</span> is the
            unclipped real inverse-FFT output; <span className="mono">MSE = 0</span> maps to{" "}
            <span className="mono">+∞</span> (lossless).
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                <tr>
                  <td>MSE</td>
                  <td className="mono">{quality.mse.toExponential(6)}</td>
                </tr>
                <tr>
                  <td>PSNR</td>
                  <td className="mono">{quality.psnr_display}</td>
                </tr>
                <tr>
                  <td>Max Imaginary Residual (|Im(IFFT)|)</td>
                  <td className="mono">{quality.max_imag_residual.toExponential(4)}</td>
                </tr>
                <tr>
                  <td>Coefficient Retention</td>
                  <td className="mono">
                    {compression.retained_coefficients.toLocaleString()} /{" "}
                    {compression.total_coefficients.toLocaleString()} (
                    {formatNumber(compression.actual_retention_pct, 4)}%)
                  </td>
                </tr>
                <tr>
                  <td>Coefficient Reduction Ratio</td>
                  <td className="mono">
                    {formatNumber(compression.coefficient_reduction_ratio, 4)}× (
                    {formatNumber(compression.coefficient_reduction_pct, 2)}% discarded; not file
                    size)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="card stack-md">
          <h2 className="card-title">Parseval&apos;s Theorem Verification</h2>
          <div className="formula-box">
            Σₓ Σᵧ |I(x, y)|² = (1 / (M · N)) · Σᵤ Σᵥ |F(u, v)|²
          </div>
          <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            NumPy&apos;s <span className="mono">fft2</span> is unnormalized forward and divides by{" "}
            <span className="mono">M · N</span> on <span className="mono">ifft2</span>, so spectral
            energy is divided by <span className="mono">M · N</span> prior to comparison.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                <tr>
                  <td>Spatial Domain Energy</td>
                  <td className="mono">{parseval.spatial_energy.toExponential(8)}</td>
                </tr>
                <tr>
                  <td>Frequency Energy (Unnormalized)</td>
                  <td className="mono">
                    {parseval.frequency_energy_unnormalized.toExponential(8)}
                  </td>
                </tr>
                <tr>
                  <td>Frequency Energy (Normalized by MN)</td>
                  <td className="mono">{parseval.frequency_energy_normalized.toExponential(8)}</td>
                </tr>
                <tr>
                  <td>Parseval Absolute Error</td>
                  <td className="mono">{parseval.absolute_error.toExponential(4)}</td>
                </tr>
                <tr>
                  <td>Parseval Relative Error</td>
                  <td className="mono">{parseval.relative_error.toExponential(4)}</td>
                </tr>
                <tr>
                  <td>Retained Spectral Energy</td>
                  <td className="mono">
                    {compression.retained_spectral_energy.toExponential(6)} (
                    {formatNumber(compression.energy_retention_pct, 3)}%)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card stack-md">
        <div>
          <h2 className="card-title">Execution Timings (time.perf_counter)</h2>
          <p className="card-subtitle">
            Measured sequentially across FFT, coefficient selection, IFFT, and evaluation stages.
          </p>
        </div>
        <div className="grid-5">
          <MetricCard label="1. FFT Execution Time" value={formatMs(timings.fft_time_ms)} />
          <MetricCard label="2. Coefficient Selection" value={formatMs(timings.selection_time_ms)} />
          <MetricCard label="3. IFFT Execution Time" value={formatMs(timings.ifft_time_ms)} />
          <MetricCard label="4. Metric Evaluation" value={formatMs(timings.evaluation_time_ms)} />
          <MetricCard
            label="Total Processing Time"
            value={formatMs(timings.total_processing_time_ms)}
            note="Includes all 4 stages"
          />
        </div>
      </div>
    </div>
  );
}
