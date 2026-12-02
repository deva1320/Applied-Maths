import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, FileJson, FileSpreadsheet, Loader2, Play, RotateCcw } from "lucide-react";
import type {
  CompressionResult,
  ExperimentResult,
  ImageSourceKind,
  PageId,
  ProcessingMode,
  UploadedImageState,
} from "../types/fourier";
import { downloadFromApi, resolveApiUrl } from "../services/apiClient";
import { formatMs, formatNumber, formatScientific } from "../utils/formatters";
import { ImageComparison } from "../components/ImageComparison";
import { StatusBanner } from "../components/StatusBanner";

interface ResultsGraphsPageProps {
  uploaded: UploadedImageState | null;
  processingMode: ProcessingMode;
  experiment: ExperimentResult | null;
  experimentSourceKind: ImageSourceKind | null;
  selectedComparisonResult: CompressionResult | null;
  onSelectComparisonResult: (res: CompressionResult) => void;
  isRunning: boolean;
  isLoadingPrimary: boolean;
  error: string | null;
  onRunExperiment: (retentions: number[]) => void;
  onUsePrimarySample: () => void;
  onNavigate: (page: PageId) => void;
}

const DEFAULT_SWEEP = [1, 5, 10, 20, 40, 60, 80, 100];

const TOOLTIP_STYLE = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #DCE3ED",
  borderRadius: 8,
  color: "#172554",
  boxShadow: "0 4px 12px rgba(23, 37, 84, 0.1)",
  fontSize: "12.5px",
};

export function ResultsGraphsPage({
  uploaded,
  processingMode,
  experiment,
  experimentSourceKind,
  selectedComparisonResult,
  onSelectComparisonResult,
  isRunning,
  isLoadingPrimary,
  error,
  onRunExperiment,
  onUsePrimarySample,
  onNavigate,
}: ResultsGraphsPageProps) {
  const [selectedRetentions, setSelectedRetentions] = useState<number[]>(DEFAULT_SWEEP);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const toggleRetention = (val: number) => {
    setSelectedRetentions((prev) => {
      if (prev.includes(val)) {
        return prev.length > 1 ? prev.filter((x) => x !== val) : prev;
      }
      return [...prev, val].sort((a, b) => a - b);
    });
  };

  const handleDownload = async (url: string, fallback: string) => {
    setDownloadError(null);
    try {
      await downloadFromApi(url, fallback);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Download failed.");
    }
  };

  const sortedByRatio = experiment
    ? [...experiment.results].sort(
        (a, b) =>
          a.compression.coefficient_reduction_ratio - b.compression.coefficient_reduction_ratio
      )
    : [];

  const isLosslessOrNearLossless = (r: ExperimentResult["results"][number]) =>
    r.quality.psnr_is_infinite ||
    r.quality.psnr_db === null ||
    r.quality.mse <= 1e-12 ||
    (r.quality.psnr_db ?? 0) > 120;

  const finitePsnrData = sortedByRatio
    .filter((r) => !isLosslessOrNearLossless(r))
    .map((r) => ({
      retentionLabel: `${r.compression.requested_retention_pct}%`,
      reductionRatio: Number(r.compression.coefficient_reduction_ratio.toFixed(3)),
      psnrDb: Number((r.quality.psnr_db ?? 0).toFixed(3)),
    }));

  const mseData = sortedByRatio.map((r) => ({
    retentionLabel: `${r.compression.requested_retention_pct}%`,
    reductionRatio: Number(r.compression.coefficient_reduction_ratio.toFixed(3)),
    mse: Number(r.quality.mse.toFixed(6)),
  }));

  const sortedByRetention = experiment
    ? [...experiment.results].sort(
        (a, b) => a.compression.requested_retention_pct - b.compression.requested_retention_pct
      )
    : [];

  const energyAndReductionData = sortedByRetention.map((r) => ({
    retentionLabel: `${r.compression.requested_retention_pct}%`,
    energyRetainedPct: Number(r.compression.energy_retention_pct.toFixed(3)),
    coeffReductionPct: Number(r.compression.coefficient_reduction_pct.toFixed(2)),
  }));

  const parsevalData = sortedByRetention.map((r) => ({
    retentionLabel: `${r.compression.requested_retention_pct}%`,
    spatialEnergy: r.parseval.spatial_energy,
    normalizedFreqEnergy: r.parseval.frequency_energy_normalized,
  }));

  const timingData = sortedByRetention.map((r) => ({
    retentionLabel: `${r.compression.requested_retention_pct}%`,
    fftMs: Number(r.timings.fft_time_ms.toFixed(3)),
    selectionMs: Number(r.timings.selection_time_ms.toFixed(3)),
    ifftMs: Number(r.timings.ifft_time_ms.toFixed(3)),
    evalMs: Number(r.timings.evaluation_time_ms.toFixed(3)),
  }));

  const losslessPoints = experiment?.results.filter(isLosslessOrNearLossless) ?? [];

  return (
    <div className="stack-lg">
      <div className="card stack-md">
        <div className="card-header" style={{ marginBottom: 0, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 className="card-title">Multi-Retention Experiment Sweep</h2>
              {uploaded && (
                <span className={`badge ${uploaded.sourceKind === "primary" ? "info" : "neutral"}`}>
                  {uploaded.sourceKind === "primary"
                    ? "Primary Capstone Sample"
                    : "Uploaded Image"}
                </span>
              )}
            </div>
            <p className="card-subtitle mono">
              {uploaded
                ? `${uploaded.file.name} (${uploaded.naturalWidth} × ${uploaded.naturalHeight} px) · ${processingMode.toUpperCase()}`
                : "Select the Primary Capstone Sample or upload an image."}
            </p>
          </div>
          <div className="chip-group">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onUsePrimarySample}
              disabled={isRunning || isLoadingPrimary}
            >
              <RotateCcw size={13} /> Use Primary Sample
            </button>
            {!uploaded && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate("compression")}
              >
                Upload Image <ArrowRight size={14} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!uploaded || isRunning || selectedRetentions.length === 0}
              onClick={() => onRunExperiment(selectedRetentions)}
            >
              {isRunning ? (
                <>
                  <Loader2 size={15} className="spin" /> Running {selectedRetentions.length} Passes...
                </>
              ) : (
                <>
                  <Play size={15} /> Run Experiment ({selectedRetentions.length})
                </>
              )}
            </button>
          </div>
        </div>

        <div className="chip-group">
          {DEFAULT_SWEEP.map((pct) => (
            <button
              key={pct}
              type="button"
              className={`chip-btn mono ${selectedRetentions.includes(pct) ? "active" : ""}`}
              onClick={() => toggleRetention(pct)}
              disabled={isRunning}
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} />}
      {downloadError && <StatusBanner variant="error" message={downloadError} />}

      {!experiment && !isRunning && (
        <StatusBanner
          variant="info"
          message="Click Run Experiment above to execute all selected retention passes on the Python backend and plot the actual comparison charts."
        />
      )}

      {selectedComparisonResult && (
        <ImageComparison
          originalUrl={resolveApiUrl(selectedComparisonResult.urls.original_image)}
          reconstructedUrl={resolveApiUrl(selectedComparisonResult.urls.reconstructed_image)}
          width={selectedComparisonResult.input_metadata.width}
          height={selectedComparisonResult.input_metadata.height}
          processingMode={selectedComparisonResult.input_metadata.processing_mode}
          retentionPct={selectedComparisonResult.compression.actual_retention_pct}
        />
      )}

      {experiment && (
        <div className="stack-lg">
          <div
            className="card"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              padding: "14px 18px",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
                  Experiment Sweep Results · {experiment.results.length} Retention Levels
                </span>
                {experimentSourceKind && (
                  <span
                    className={`badge ${experimentSourceKind === "primary" ? "info" : "neutral"}`}
                  >
                    {experimentSourceKind === "primary"
                      ? "Primary Capstone Sample"
                      : "Uploaded Image"}
                  </span>
                )}
              </div>
              <div className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                {experiment.input_metadata.filename} · {experiment.input_metadata.width}×
                {experiment.input_metadata.height} ·{" "}
                {experiment.input_metadata.processing_mode.toUpperCase()}
              </div>
            </div>
            <div className="chip-group">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  handleDownload(
                    experiment.urls.download_json,
                    `${experiment.input_metadata.filename}_experiment.json`
                  )
                }
              >
                <FileJson size={14} /> Experiment JSON
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  handleDownload(
                    experiment.urls.download_csv,
                    `${experiment.input_metadata.filename}_experiment.csv`
                  )
                }
              >
                <FileSpreadsheet size={14} /> Experiment CSV
              </button>
            </div>
          </div>

          <div className="grid-2">
            {/* PSNR Comparison Graph */}
            <div className="card stack-md">
              <div>
                <h3 className="card-title">PSNR Comparison (Coefficient Reduction Ratio vs. PSNR)</h3>
                <p className="card-subtitle">
                  {experiment.input_metadata.filename} ({experiment.input_metadata.processing_mode}).
                  {losslessPoints.length > 0
                    ? ` Near-lossless / lossless (${losslessPoints
                        .map(
                          (p) =>
                            `${p.compression.requested_retention_pct}%: ${p.quality.psnr_display}`
                        )
                        .join(", ")}) omitted from finite axis.`
                    : ""}
                </p>
              </div>
              <div style={{ width: "100%", height: 290 }}>
                <ResponsiveContainer>
                  <LineChart
                    data={finitePsnrData}
                    margin={{ top: 10, right: 18, left: 6, bottom: 20 }}
                  >
                    <CartesianGrid stroke="#DCE3ED" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="reductionRatio"
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                      label={{
                        value: "Coefficient Reduction Ratio (Total / Retained)",
                        position: "insideBottom",
                        offset: -10,
                        fill: "#475569",
                        fontSize: 12,
                      }}
                    />
                    <YAxis
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                      label={{
                        value: "PSNR (dB)",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#475569",
                        fontSize: 12,
                      }}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: number) => [`${val.toFixed(3)} dB`, "PSNR"]}
                      labelFormatter={(label, payload) => {
                        const ret = payload?.[0]?.payload?.retentionLabel;
                        return `Reduction ${label}× (${ret ?? ""} retained)`;
                      }}
                    />
                    <Line
                      type="linear"
                      dataKey="psnrDb"
                      name="PSNR (dB)"
                      stroke="#0875E1"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#0875E1", stroke: "#FFFFFF", strokeWidth: 1.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* MSE Comparison Graph */}
            <div className="card stack-md">
              <div>
                <h3 className="card-title">MSE Comparison (Coefficient Reduction Ratio vs. MSE)</h3>
                <p className="card-subtitle">
                  Unclipped float64 [0, 255] Mean Squared Error across reduction ratios.
                </p>
              </div>
              <div style={{ width: "100%", height: 290 }}>
                <ResponsiveContainer>
                  <LineChart
                    data={mseData}
                    margin={{ top: 10, right: 18, left: 6, bottom: 20 }}
                  >
                    <CartesianGrid stroke="#DCE3ED" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="reductionRatio"
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                      label={{
                        value: "Coefficient Reduction Ratio (Total / Retained)",
                        position: "insideBottom",
                        offset: -10,
                        fill: "#475569",
                        fontSize: 12,
                      }}
                    />
                    <YAxis
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                      tickFormatter={(v) => Number(v).toExponential(1)}
                      label={{
                        value: "MSE",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#475569",
                        fontSize: 12,
                      }}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: number) => [val.toExponential(4), "MSE"]}
                      labelFormatter={(label, payload) => {
                        const ret = payload?.[0]?.payload?.retentionLabel;
                        return `Reduction ${label}× (${ret ?? ""} retained)`;
                      }}
                    />
                    <Line
                      type="linear"
                      dataKey="mse"
                      name="MSE"
                      stroke="#DC4C4C"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#DC4C4C", stroke: "#FFFFFF", strokeWidth: 1.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Energy Retention & Coefficient Reduction Graph */}
            <div className="card stack-md">
              <div>
                <h3 className="card-title">Energy Retention vs. Coefficient Reduction (%)</h3>
                <p className="card-subtitle">
                  Spectral energy retained (%) compared against discarded coefficient percentage (%).
                </p>
              </div>
              <div style={{ width: "100%", height: 290 }}>
                <ResponsiveContainer>
                  <BarChart
                    data={energyAndReductionData}
                    margin={{ top: 10, right: 18, left: 4, bottom: 20 }}
                  >
                    <CartesianGrid stroke="#DCE3ED" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="retentionLabel"
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                      label={{
                        value: "Percentage (%)",
                        angle: -90,
                        position: "insideLeft",
                        fill: "#475569",
                        fontSize: 12,
                      }}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: number, name: string) => [`${val.toFixed(2)}%`, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", color: "#475569" }} />
                    <Bar
                      dataKey="energyRetainedPct"
                      name="Energy Retained (%)"
                      fill="#0875E1"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="coeffReductionPct"
                      name="Coefficient Reduction (%)"
                      fill="#16A36A"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Parseval Verification Graph */}
            <div className="card stack-md">
              <div>
                <h3 className="card-title">Parseval Energy Verification (Spatial vs. Frequency)</h3>
                <p className="card-subtitle">
                  Σ|I|² vs (1/MN)·Σ|F|² confirming energy conservation across runs.
                </p>
              </div>
              <div style={{ width: "100%", height: 290 }}>
                <ResponsiveContainer>
                  <BarChart
                    data={parsevalData}
                    margin={{ top: 10, right: 18, left: 8, bottom: 20 }}
                  >
                    <CartesianGrid stroke="#DCE3ED" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="retentionLabel"
                      stroke="#DCE3ED"
                      tick={{ fontSize: 12, fill: "#475569" }}
                    />
                    <YAxis
                      stroke="#DCE3ED"
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickFormatter={(v) => Number(v).toExponential(1)}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: number, name: string) => [val.toExponential(6), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", color: "#475569" }} />
                    <Bar
                      dataKey="spatialEnergy"
                      name="Spatial Energy"
                      fill="#0875E1"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="normalizedFreqEnergy"
                      name="Normalized Freq Energy"
                      fill="#16A36A"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Compression Performance Visualization (Stage Timings) */}
          <div className="card stack-md">
            <div>
              <h3 className="card-title">Compression Performance: Stage Execution Timing (ms)</h3>
              <p className="card-subtitle">
                Measured with Python time.perf_counter() for FFT, coefficient selection, IFFT, and
                metric evaluation.
              </p>
            </div>
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer>
                <BarChart
                  data={timingData}
                  margin={{ top: 10, right: 18, left: 4, bottom: 20 }}
                >
                  <CartesianGrid stroke="#DCE3ED" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="retentionLabel"
                    stroke="#DCE3ED"
                    tick={{ fontSize: 12, fill: "#475569" }}
                  />
                  <YAxis
                    stroke="#DCE3ED"
                    tick={{ fontSize: 12, fill: "#475569" }}
                    label={{
                      value: "Time (ms)",
                      angle: -90,
                      position: "insideLeft",
                      fill: "#475569",
                      fontSize: 12,
                    }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: number, name: string) => [`${val.toFixed(3)} ms`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#475569" }} />
                  <Bar dataKey="fftMs" stackId="t" name="FFT (ms)" fill="#0875E1" />
                  <Bar dataKey="selectionMs" stackId="t" name="Selection (ms)" fill="#E59A23" />
                  <Bar dataKey="ifftMs" stackId="t" name="IFFT (ms)" fill="#475569" />
                  <Bar dataKey="evalMs" stackId="t" name="Evaluation (ms)" fill="#16A36A" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card stack-md">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h3 className="card-title">Experiment Comparison Table</h3>
                <p className="card-subtitle">
                  Click Inspect on any row to preview its Original vs. Reconstructed comparison above.
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Requested %</th>
                    <th>Actual Retention %</th>
                    <th>Retained / Total Coeffs</th>
                    <th>Coeff Reduction Ratio</th>
                    <th>Coeff Reduction %</th>
                    <th>Energy Retained %</th>
                    <th>MSE</th>
                    <th>PSNR</th>
                    <th>Parseval</th>
                    <th>Total Time</th>
                    <th>Preview</th>
                  </tr>
                </thead>
                <tbody className="mono">
                  {sortedByRetention.map((r) => (
                    <tr key={r.result_id}>
                      <td>{r.compression.requested_retention_pct}%</td>
                      <td>{formatNumber(r.compression.actual_retention_pct, 3)}%</td>
                      <td>
                        {r.compression.retained_coefficients.toLocaleString()} /{" "}
                        {r.compression.total_coefficients.toLocaleString()}
                      </td>
                      <td>{formatNumber(r.compression.coefficient_reduction_ratio, 2)}×</td>
                      <td>{formatNumber(r.compression.coefficient_reduction_pct, 2)}%</td>
                      <td>{formatNumber(r.compression.energy_retention_pct, 3)}%</td>
                      <td>{formatScientific(r.quality.mse, 3)}</td>
                      <td>
                        {r.compression.requested_retention_pct === 100 && !r.quality.psnr_is_infinite
                          ? `${r.quality.psnr_display} (Near-Lossless)`
                          : r.quality.psnr_display}
                      </td>
                      <td>
                        <span className={`badge ${r.parseval.passed ? "success" : "error"}`}>
                          {r.parseval.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                      <td>{formatMs(r.timings.total_processing_time_ms)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onSelectComparisonResult(r)}
                        >
                          Compare
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
