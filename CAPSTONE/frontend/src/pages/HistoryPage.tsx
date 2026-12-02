import { Eye, Trash2 } from "lucide-react";
import type { HistoryEntry } from "../types/fourier";
import { formatMs, formatNumber, formatScientific, formatTimestamp } from "../utils/formatters";
import { StatusBanner } from "../components/StatusBanner";

interface HistoryPageProps {
  history: HistoryEntry[];
  onLoadEntry: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
}

export function HistoryPage({
  history,
  onLoadEntry,
  onClearHistory,
}: HistoryPageProps) {
  return (
    <div className="stack-lg">
      <div className="card" style={{ padding: "14px 18px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            Session-local records stored in browser <span className="mono">sessionStorage</span> (
            {history.length} {history.length === 1 ? "entry" : "entries"}).
          </div>
          {history.length > 0 && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={onClearHistory}
            >
              <Trash2 size={14} /> Clear Session History
            </button>
          )}
        </div>
      </div>

      {history.length === 0 ? (
        <StatusBanner
          variant="info"
          message="No experiments recorded in this browser session yet. Run a compression or multi-retention sweep to populate experiment history."
        />
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Experiment ID</th>
                  <th>Image Name</th>
                  <th>Dimensions</th>
                  <th>Retention %</th>
                  <th>MSE</th>
                  <th>PSNR</th>
                  <th>Energy Retention</th>
                  <th>Execution Time</th>
                  <th>Date &amp; Time</th>
                  <th>View Results</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => {
                  const single = entry.singleResult;
                  const exp = entry.experimentResult;

                  let mseCell = "—";
                  let psnrCell = "—";
                  let energyCell = "—";
                  let timeCell = "—";

                  if (single) {
                    mseCell = formatScientific(single.quality.mse, 3);
                    psnrCell = single.quality.psnr_display;
                    energyCell = `${formatNumber(single.compression.energy_retention_pct, 3)}%`;
                    timeCell = formatMs(single.timings.total_processing_time_ms);
                  } else if (exp && exp.results.length > 0) {
                    const first = exp.results[0];
                    const last = exp.results[exp.results.length - 1];
                    const totalSweepMs = exp.results.reduce(
                      (acc, r) => acc + r.timings.total_processing_time_ms,
                      0
                    );
                    mseCell = `${formatScientific(last.quality.mse, 2)} – ${formatScientific(
                      first.quality.mse,
                      2
                    )}`;
                    psnrCell = `${first.quality.psnr_display} – ${last.quality.psnr_display}`;
                    energyCell = `${formatNumber(
                      first.compression.energy_retention_pct,
                      2
                    )}% – ${formatNumber(last.compression.energy_retention_pct, 2)}%`;
                    timeCell = formatMs(totalSweepMs);
                  }

                  return (
                    <tr key={entry.id}>
                      <td className="mono" title={entry.id}>
                        {entry.id.slice(0, 8)}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontWeight: 600 }}>{entry.filename}</span>
                          <span
                            className={`badge ${
                              entry.sourceKind === "primary" ? "info" : "neutral"
                            }`}
                          >
                            {entry.sourceKind === "primary" ? "Primary" : "Uploaded"}
                          </span>
                        </div>
                      </td>
                      <td className="mono">
                        {entry.width} × {entry.height}
                      </td>
                      <td className="mono">{entry.summaryRetention}</td>
                      <td className="mono">{mseCell}</td>
                      <td className="mono">{psnrCell}</td>
                      <td className="mono">{energyCell}</td>
                      <td className="mono">{timeCell}</td>
                      <td className="mono">{formatTimestamp(entry.timestamp)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onLoadEntry(entry)}
                        >
                          <Eye size={13} /> View Results
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
