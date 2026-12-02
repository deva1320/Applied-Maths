import { useRef, useState } from "react";
import { Download, Loader2, Play, RotateCcw, UploadCloud } from "lucide-react";
import type {
  CompressionResult,
  HealthResponse,
  HistoryEntry,
  ImageSourceKind,
  PageId,
  ProcessingMode,
  UploadedImageState,
} from "../types/fourier";
import { downloadFromApi, resolveApiUrl } from "../services/apiClient";
import {
  formatBytes,
  formatMs,
  formatNumber,
  formatScientific,
  formatTimestamp,
} from "../utils/formatters";
import { PRIMARY_SAMPLE_META } from "../utils/primarySample";
import { ImageComparison } from "../components/ImageComparison";
import { MetricCard } from "../components/MetricCard";
import { StatusBanner } from "../components/StatusBanner";

interface DashboardPageProps {
  health: HealthResponse | null;
  healthStatus: "checking" | "online" | "offline";
  uploaded: UploadedImageState | null;
  isLoadingPrimary: boolean;
  onUsePrimarySample: () => void;
  onSelectFile: (file: File) => void;
  processingMode: ProcessingMode;
  onChangeMode: (mode: ProcessingMode) => void;
  retentionPct: number;
  onChangeRetention: (val: number) => void;
  isRunning: boolean;
  runError: string | null;
  result: CompressionResult | null;
  resultSourceKind: ImageSourceKind | null;
  onRunCompression: () => void;
  history: HistoryEntry[];
  onNavigate: (page: PageId) => void;
  onLoadHistoryEntry: (entry: HistoryEntry) => void;
}

const QUICK_PRESETS = [1, 5, 10, 20, 40, 60, 80, 100];

export function DashboardPage({
  healthStatus,
  uploaded,
  isLoadingPrimary,
  onUsePrimarySample,
  onSelectFile,
  processingMode,
  onChangeMode,
  retentionPct,
  onChangeRetention,
  isRunning,
  runError,
  result,
  resultSourceKind,
  onRunCompression,
  history,
  onNavigate,
  onLoadHistoryEntry,
}: DashboardPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownloadPng = async () => {
    if (!result) return;
    setDownloadError(null);
    try {
      await downloadFromApi(
        `${result.urls.reconstructed_image}?download=1`,
        `${result.input_metadata.filename}_reconstructed.png`
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Download failed.");
    }
  };

  return (
    <div className="stack-lg">
      {healthStatus === "offline" && (
        <StatusBanner
          variant="error"
          message="The Python FastAPI backend is unreachable. Verify VITE_API_BASE_URL or ensure the backend service is running."
        />
      )}

      <div className="grid-2">
        {/* Image Selection & Original Preview */}
        <div className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0, flexWrap: "wrap" }}>
            <div>
              <h2 className="card-title">Image Selection</h2>
              <p className="card-subtitle">
                Primary PPT sample ({PRIMARY_SAMPLE_META.filename}) or any valid PNG/JPEG.
              </p>
            </div>
            <div className="chip-group">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onUsePrimarySample}
                disabled={isRunning || isLoadingPrimary}
              >
                <RotateCcw size={13} />
                Use Primary Sample
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRunning}
              >
                <UploadCloud size={14} />
                Upload Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onSelectFile(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {uploaded ? (
            <div className="stack-md">
              <div
                style={{
                  display: "flex",
                  gap: 16,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    width: 176,
                    height: 126,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--bg-image-stage)",
                    display: "grid",
                    placeItems: "center",
                    overflow: "hidden",
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={uploaded.previewUrl}
                    alt={`Original preview of ${uploaded.file.name}`}
                    style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                  />
                </div>

                <div style={{ flex: 1, minWidth: 210 }} className="stack-sm">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                      {uploaded.file.name}
                    </span>
                    <span
                      className={`badge ${uploaded.sourceKind === "primary" ? "info" : "neutral"}`}
                    >
                      {uploaded.sourceKind === "primary"
                        ? "Primary Capstone Sample"
                        : "Uploaded Image"}
                    </span>
                  </div>

                  <div
                    className="meta-strip"
                    style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}
                  >
                    <div className="meta-cell" style={{ borderBottom: "1px solid var(--border)" }}>
                      <span className="meta-key">Dimensions</span>
                      <span className="meta-val mono">
                        {uploaded.naturalWidth} × {uploaded.naturalHeight} px
                      </span>
                    </div>
                    <div
                      className="meta-cell"
                      style={{ borderRight: "none", borderBottom: "1px solid var(--border)" }}
                    >
                      <span className="meta-key">Format</span>
                      <span className="meta-val mono">
                        {(uploaded.file.type || "image").replace("image/", "").toUpperCase()}
                      </span>
                    </div>
                    <div className="meta-cell">
                      <span className="meta-key">File Size</span>
                      <span className="meta-val mono">{formatBytes(uploaded.file.size)}</span>
                    </div>
                    <div className="meta-cell" style={{ borderRight: "none" }}>
                      <span className="meta-key">Mode</span>
                      <span className="meta-val mono">{processingMode.toUpperCase()}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ color: "var(--text-muted)", fontSize: "0.86rem" }}>
              {isLoadingPrimary ? "Loading Primary Capstone Sample..." : "No image selected."}
            </div>
          )}
        </div>

        {/* Compression Settings & Retention Slider */}
        <div className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">Compression Settings</h2>
              <p className="card-subtitle">
                Configure domain mode and Fourier coefficient retention percentage.
              </p>
            </div>
            <span className="badge info mono">{retentionPct}%</span>
          </div>

          <div className="chip-group" role="group" aria-label="Processing mode">
            <button
              type="button"
              className={`chip-btn ${processingMode === "grayscale" ? "active" : ""}`}
              onClick={() => onChangeMode("grayscale")}
              disabled={isRunning}
            >
              Grayscale (Default)
            </button>
            <button
              type="button"
              className={`chip-btn ${processingMode === "rgb" ? "active" : ""}`}
              onClick={() => onChangeMode("rgb")}
              disabled={isRunning}
            >
              RGB (Per-Channel)
            </button>
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.82rem",
                color: "var(--text-secondary)",
                marginBottom: 6,
              }}
            >
              <label htmlFor="dashboard-retention-slider">Coefficient Retention Slider</label>
              <span className="mono" style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                {retentionPct}%
              </span>
            </div>
            <input
              id="dashboard-retention-slider"
              type="range"
              min={1}
              max={100}
              step={1}
              value={Math.min(100, Math.max(1, Math.round(retentionPct)))}
              onChange={(e) => onChangeRetention(Number(e.target.value))}
              disabled={isRunning}
              className="range-slider"
            />
          </div>

          <div className="chip-group" role="group" aria-label="Retention quick presets">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`chip-btn mono ${retentionPct === preset ? "active" : ""}`}
                onClick={() => onChangeRetention(preset)}
                disabled={isRunning}
              >
                {preset}%
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: "auto" }}
            disabled={!uploaded || isRunning || healthStatus === "offline"}
            onClick={onRunCompression}
          >
            {isRunning ? (
              <>
                <Loader2 size={16} className="spin" /> Running 2D FFT Compression...
              </>
            ) : (
              <>
                <Play size={16} /> Run Compression
              </>
            )}
          </button>
        </div>
      </div>

      {runError && <StatusBanner variant="error" message={runError} />}
      {downloadError && <StatusBanner variant="error" message={downloadError} />}

      {/* Result Metrics & Image Comparison */}
      {result && (
        <div className="stack-lg">
          <div className="card stack-md">
            <div className="card-header" style={{ marginBottom: 0, flexWrap: "wrap" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h2 className="card-title">Result Metrics</h2>
                  {resultSourceKind && (
                    <span className={`badge ${resultSourceKind === "primary" ? "info" : "neutral"}`}>
                      {resultSourceKind === "primary"
                        ? "Primary Capstone Sample"
                        : "Uploaded Image"}
                    </span>
                  )}
                </div>
                <p className="card-subtitle mono">
                  {result.input_metadata.filename} · {result.input_metadata.width} ×{" "}
                  {result.input_metadata.height} px ·{" "}
                  {result.input_metadata.processing_mode.toUpperCase()}
                </p>
              </div>
              <div className="chip-group">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate("fourier")}
                >
                  Fourier Analysis
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate("evaluation")}
                >
                  Math Evaluation
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate("results")}
                >
                  Results &amp; Graphs
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleDownloadPng}
                >
                  <Download size={14} /> Download PNG
                </button>
              </div>
            </div>

            <div className="grid-4">
              <MetricCard
                label="PSNR / MSE"
                value={result.quality.psnr_display}
                note={`MSE = ${formatScientific(result.quality.mse, 3)}`}
              />
              <MetricCard
                label="Retained Coefficients"
                value={`${result.compression.retained_coefficients.toLocaleString()} / ${result.compression.total_coefficients.toLocaleString()}`}
                note={`Actual ${formatNumber(result.compression.actual_retention_pct, 3)}%`}
              />
              <MetricCard
                label="Coeff Reduction Ratio"
                value={`${formatNumber(result.compression.coefficient_reduction_ratio, 2)}×`}
                note={`${formatNumber(result.compression.coefficient_reduction_pct, 2)}% discarded`}
              />
              <MetricCard
                label="Energy & Parseval"
                value={`${formatNumber(result.compression.energy_retention_pct, 3)}%`}
                note={`${result.parseval.passed ? "Parseval PASS" : "Parseval FAIL"} · ${formatMs(
                  result.timings.total_processing_time_ms
                )}`}
                badge={
                  <span className={`badge ${result.parseval.passed ? "success" : "error"}`}>
                    {result.parseval.passed ? "PASS" : "FAIL"}
                  </span>
                }
              />
            </div>
          </div>

          <ImageComparison
            originalUrl={resolveApiUrl(result.urls.original_image)}
            reconstructedUrl={resolveApiUrl(result.urls.reconstructed_image)}
            width={result.input_metadata.width}
            height={result.input_metadata.height}
            processingMode={result.input_metadata.processing_mode}
            retentionPct={result.compression.actual_retention_pct}
          />
        </div>
      )}

      {/* Recent Session History */}
      {history.length > 0 && (
        <div className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">Recent Experiments</h2>
              <p className="card-subtitle">Session-local runs recorded from the Python backend.</p>
            </div>
            <button
              type="button"
              className="btn btn-tertiary btn-sm"
              onClick={() => onNavigate("history")}
            >
              View All ({history.length})
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Source</th>
                  <th>Dimensions</th>
                  <th>Retention</th>
                  <th>Date &amp; Time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 4).map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.filename}</td>
                    <td>
                      <span
                        className={`badge ${entry.sourceKind === "primary" ? "info" : "neutral"}`}
                      >
                        {entry.sourceKind === "primary" ? "Primary Sample" : "Uploaded"}
                      </span>
                    </td>
                    <td className="mono">
                      {entry.width} × {entry.height}
                    </td>
                    <td className="mono">{entry.summaryRetention}</td>
                    <td className="mono">{formatTimestamp(entry.timestamp)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onLoadHistoryEntry(entry)}
                      >
                        View Results
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
