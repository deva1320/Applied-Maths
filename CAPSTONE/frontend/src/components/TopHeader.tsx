import { useState } from "react";
import { Bell, User } from "lucide-react";
import type { HealthResponse, PageId } from "../types/fourier";

interface TopHeaderProps {
  activePage: PageId;
  health: HealthResponse | null;
  healthStatus: "checking" | "online" | "offline";
  historyCount: number;
}

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: "Dashboard",
  compression: "Image Compression",
  fourier: "Fourier Analysis",
  evaluation: "Mathematical Evaluation",
  results: "Results & Graphs",
  history: "Experiment History",
};

export function TopHeader({
  activePage,
  health,
  healthStatus,
  historyCount,
}: TopHeaderProps) {
  const [openPanel, setOpenPanel] = useState<"notifications" | "profile" | null>(null);

  const togglePanel = (panel: "notifications" | "profile") => {
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

  return (
    <header className="top-header">
      <h1 className="top-header-title">{PAGE_TITLES[activePage]}</h1>

      <div className="top-header-actions">
        <button
          type="button"
          className="icon-btn"
          aria-label="System notifications and API status"
          aria-expanded={openPanel === "notifications"}
          onClick={() => togglePanel("notifications")}
          title="Backend & session notifications"
        >
          <Bell size={17} strokeWidth={1.85} />
        </button>

        <button
          type="button"
          className="icon-btn"
          aria-label="Workspace profile and environment details"
          aria-expanded={openPanel === "profile"}
          onClick={() => togglePanel("profile")}
          title="Workspace details"
        >
          <User size={17} strokeWidth={1.85} />
        </button>

        {openPanel === "notifications" && (
          <div className="header-popover" role="dialog" aria-label="System Status">
            <div style={{ fontWeight: 700, fontSize: "0.86rem", marginBottom: 8 }}>
              Backend &amp; Session Status
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }} className="stack-sm">
              <div className="status-dot">
                <span className={`dot ${healthStatus}`} aria-hidden="true" />
                <span>
                  {healthStatus === "online"
                    ? "Python FastAPI backend connected"
                    : healthStatus === "checking"
                    ? "Checking backend connection..."
                    : "Backend offline on port 8000"}
                </span>
              </div>
              {health && (
                <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                  Python {health.python_version} · NumPy {health.numpy_version} · Pillow{" "}
                  {health.pillow_version}
                </div>
              )}
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                Session experiments recorded: <strong>{historyCount}</strong>
              </div>
            </div>
          </div>
        )}

        {openPanel === "profile" && (
          <div className="header-popover" role="dialog" aria-label="Workspace Information">
            <div style={{ fontWeight: 700, fontSize: "0.86rem", marginBottom: 6 }}>
              Applied Mathematics Capstone
            </div>
            <div style={{ fontSize: "0.81rem", color: "var(--text-secondary)" }} className="stack-sm">
              <div>2D Fourier Transform Image Compression</div>
              <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                Local-first session workspace (no external database; history stored in browser
                sessionStorage).
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

