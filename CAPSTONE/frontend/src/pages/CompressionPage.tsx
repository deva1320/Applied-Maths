import { useEffect, useState } from "react";
import { Download, FileJson, FileSpreadsheet, Loader2, Play } from "lucide-react";
import type {
  CompressionResult,
  ImageSourceKind,
  PageId,
  ProcessingMode,
  UploadedImageState,
} from "../types/fourier";
import { downloadFromApi, resolveApiUrl } from "../services/apiClient";
import { formatBytes, formatMs, formatNumber, formatScientific } from "../utils/formatters";
import { ImageDropzone } from "../components/ImageDropzone";
import { ImageComparison } from "../components/ImageComparison";
import { MetricCard } from "../components/MetricCard";
import { StatusBanner } from "../components/StatusBanner";

interface CompressionPageProps {
  uploaded: UploadedImageState | null;
  uploadError: string | null;
  isLoadingPrimary: boolean;
  onSelectFile: (file: File) => void;
  onUsePrimarySample: () => void;
  processingMode: ProcessingMode;
  onChangeMode: (mode: ProcessingMode) => void;
  retentionPct: number;
  onChangeRetention: (val: number) => void;
  isRunning: boolean;
  runError: string | null;
  result: CompressionResult | null;
  resultSourceKind: ImageSourceKind | null;
  onRunCompression: () => void;
  onNavigate: (page: PageId) => void;
}

const PRESET_RETENTIONS = [1, 5, 10, 20, 40, 60, 80, 100];

export function CompressionPage({
  uploaded,
  uploadError,
  isLoadingPrimary,
  onSelectFile,
  onUsePrimarySample,
  processingMode,
  onChangeMode,
  retentionPct,
  onChangeRetention,
  isRunning,
  runError,
  result,
  resultSourceKind,
  onRunCompression,
  onNavigate,
}: CompressionPageProps) {
  const [customInput, setCustomInput] = useState<string>(String(retentionPct));
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    setCustomInput(String(retentionPct));
  }, [retentionPct]);

  const parsedCustom = Number(customInput);
  const isCustomValid =
    customInput.trim() !== "" &&
    Number.isFinite(parsedCustom) &&
    parsedCustom > 0 &&
    parsedCustom <= 100;

  const handlePresetClick = (val: number) => {
    onChangeRetention(val);
    setCustomInput(String(val));
  };

  const handleCustomChange = (raw: string) => {
    setCustomInput(raw);
    const num = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(num) && num > 0 && num <= 100) {
      onChangeRetention(num);
    }
  };

  const handleDownload = async (url: string, fallback: string) => {
    setDownloadError(null);
    try {
      await downloadFromApi(url, fallback);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Download failed.");
    }
  };

  return (
    <div className="stack-lg">
      <div className="grid-2">
        <div className="card stack-md">
          <div>
            <h2 className="card-title">1. Input Image &amp; Preview</h2>
            <p className="card-subtitle">
              Upload any PNG/JPEG image or use the Primary Capstone Sample.
            </p>
          </div>
          <ImageDropzone
            uploaded={uploaded}
            onSelectFile={onSelectFile}
            onUsePrimarySample={onUsePrimarySample}
            isLoadingPrimary={isLoadingPrimary}
            disabled={isRunning}
            errorMessage={uploadError}
          />
        </div>

        <div className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">2. Coefficient Retention Controls</h2>
              <p className="card-subtitle">
                Choose processing domain and target percentage of Fourier coefficients.
              </p>
            </div>
            <span className="badge info mono">{retentionPct}%</span>
          </div>

          <div className="stack-md">
            <div>
              <div
                style={{
                  fontSize: "0.79rem",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                }}
              >
                Processing Mode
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
            </div>

            <div>
              <div
                style={{
                  fontSize: "0.79rem",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                }}
              >
                Preset Retention Options
              </div>
              <div className="chip-group" role="group" aria-label="Retention percentage presets">
                {PRESET_RETENTIONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`chip-btn mono ${retentionPct === preset ? "active" : ""}`}
                    onClick={() => handlePresetClick(preset)}
                    disabled={isRunning}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "0.79rem",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                <label htmlFor="compression-slider">Retention Slider</label>
                <span className="mono">{retentionPct}%</span>
              </div>
              <input
                id="compression-slider"
                type="range"
                min={1}
                max={100}
                step={1}
                value={Math.min(100, Math.max(1, Math.round(retentionPct)))}
                onChange={(e) => handlePresetClick(Number(e.target.value))}
                disabled={isRunning}
                className="range-slider"
              />
            </div>

            <div>
              <label
                htmlFor="custom-retention-input"
                style={{
                  display: "block",
                  fontSize: "0.79rem",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                Custom Retention Percentage (0 &lt; r ≤ 100%)
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input
                  id="custom-retention-input"
                  type="number"
                  step="any"
                  min={0.01}
                  max={100}
                  value={customInput}
                  onChange={(e) => handleCustomChange(e.target.value)}
                  disabled={isRunning}
                  className="input-field mono"
                  style={{ width: 140 }}
                />
                <span className="mono" style={{ color: "var(--text-muted)" }}>
                  %
                </span>
                {!isCustomValid && (
                  <span style={{ color: "var(--status-error)", fontSize: "0.8rem" }}>
                    Enter a value strictly between 0 and 100.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ marginTop: "auto", paddingTop: 6 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={!uploaded || !isCustomValid || isRunning}
              onClick={onRunCompression}
            >
              {isRunning ? (
                <>
                  <Loader2 size={16} className="spin" /> Processing 2D FFT &amp; Reconstruction...
                </>
              ) : (
                <>
                  <Play size={16} /> Run Compression
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {runError && <StatusBanner variant="error" message={runError} />}
      {downloadError && <StatusBanner variant="error" message={downloadError} />}

      {result && (
        <div className="stack-lg">
          <div className="card stack-md">
            <div className="card-header" style={{ marginBottom: 0, flexWrap: "wrap" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <h2 className="card-title">Reconstructed Output &amp; Metrics</h2>
                  <span
                    className={`badge ${resultSourceKind === "primary" ? "info" : "neutral"}`}
                  >
                    {resultSourceKind === "primary" ? "Primary Capstone Sample" : "Uploaded Image"}
                  </span>
                </div>
                <p className="card-subtitle mono">
                  {result.input_metadata.filename} · {result.input_metadata.detected_format} (
                  {formatBytes(result.input_metadata.file_size_bytes)}) ·{" "}
                  {result.input_metadata.width} × {result.input_metadata.height} px ·{" "}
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
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    handleDownload(
                      `${result.urls.reconstructed_image}?download=1`,
                      `${result.input_metadata.filename}_reconstructed.png`
                    )
                  }
                >
                  <Download size={14} /> Reconstructed PNG
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    handleDownload(
                      result.urls.download_json,
                      `${result.input_metadata.filename}_report.json`
                    )
                  }
                >
                  <FileJson size={14} /> JSON
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    handleDownload(
                      result.urls.download_csv,
                      `${result.input_metadata.filename}_report.csv`
                    )
                  }
                >
                  <FileSpreadsheet size={14} /> CSV
                </button>
              </div>
            </div>

            <div className="grid-4">
              <MetricCard
                label="Actual Retained Coeffs"
                value={`${result.compression.retained_coefficients.toLocaleString()} / ${result.compression.total_coefficients.toLocaleString()}`}
                note={`Target ${result.compression.requested_retention_pct}% · Actual ${formatNumber(
                  result.compression.actual_retention_pct,
                  3
                )}%`}
              />
              <MetricCard
                label="Coeff Reduction Ratio"
                value={`${formatNumber(result.compression.coefficient_reduction_ratio, 2)}×`}
                note={`${formatNumber(
                  result.compression.coefficient_reduction_pct,
                  2
                )}% discarded (not file size)`}
              />
              <MetricCard
                label="PSNR / MSE"
                value={result.quality.psnr_display}
                note={`MSE = ${formatScientific(result.quality.mse, 3)}`}
                badge={
                  result.quality.psnr_is_infinite ? (
                    <span className="badge success">LOSSLESS</span>
                  ) : undefined
                }
              />
              <MetricCard
                label="Spectral Energy Retained"
                value={`${formatNumber(result.compression.energy_retention_pct, 3)}%`}
                note={`Parseval ${result.parseval.passed ? "PASS" : "FAIL"} · ${formatMs(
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
    </div>
  );
}
