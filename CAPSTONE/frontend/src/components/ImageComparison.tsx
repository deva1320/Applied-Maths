import { useState } from "react";
import { Columns2, SlidersHorizontal } from "lucide-react";

interface ImageComparisonProps {
  originalUrl: string;
  reconstructedUrl: string;
  width: number;
  height: number;
  processingMode: string;
  retentionPct: number;
}

export function ImageComparison({
  originalUrl,
  reconstructedUrl,
  width,
  height,
  processingMode,
  retentionPct,
}: ImageComparisonProps) {
  const [viewMode, setViewMode] = useState<"side-by-side" | "slider">("side-by-side");
  const [splitPct, setSplitPct] = useState(50);

  return (
    <div className="card stack-md">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h3 className="card-title">Spatial Domain Comparison</h3>
          <p className="card-subtitle">
            Both images rendered at identical {width} × {height} px scale in{" "}
            {processingMode === "grayscale" ? "grayscale luminance" : "RGB"} mode.
          </p>
        </div>
        <div className="chip-group" role="group" aria-label="Comparison view mode">
          <button
            type="button"
            className={`chip-btn ${viewMode === "side-by-side" ? "active" : ""}`}
            onClick={() => setViewMode("side-by-side")}
          >
            <Columns2 size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Side-by-Side
          </button>
          <button
            type="button"
            className={`chip-btn ${viewMode === "slider" ? "active" : ""}`}
            onClick={() => setViewMode("slider")}
          >
            <SlidersHorizontal size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Split Slider
          </button>
        </div>
      </div>

      {viewMode === "side-by-side" ? (
        <div className="grid-2">
          <div className="image-frame">
            <div className="image-frame-header">
              <span>Original (Processed Domain)</span>
              <span className="mono">{width} × {height}</span>
            </div>
            <div className="image-stage">
              <img src={originalUrl} alt="Original processed-domain image" />
            </div>
          </div>
          <div className="image-frame">
            <div className="image-frame-header">
              <span>Reconstructed ({retentionPct.toFixed(2)}% Coeffs)</span>
              <span className="mono">{width} × {height}</span>
            </div>
            <div className="image-stage">
              <img src={reconstructedUrl} alt="Fourier reconstructed image" />
            </div>
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <div className="split-compare-box">
            <img src={reconstructedUrl} alt="Reconstructed image base layer" />
            <div
              className="split-overlay"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img src={originalUrl} alt="Original image overlay layer" />
            </div>
            <div className="split-divider" style={{ left: `${splitPct}%` }} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              maxWidth: 720,
              margin: "0 auto",
              width: "100%",
            }}
          >
            <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Original ({splitPct}%)
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              aria-label="Split comparison slider percentage"
              onChange={(e) => setSplitPct(Number(e.target.value))}
              style={{ flex: 1, accentColor: "var(--accent)" }}
            />
            <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Reconstructed ({100 - splitPct}%)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

