import type { ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Calculator,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  RefreshCw,
  Waves,
} from "lucide-react";
import type { HealthResponse, PageId } from "../types/fourier";

interface SidebarNavProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  health: HealthResponse | null;
  healthStatus: "checking" | "online" | "offline";
  onRefreshHealth: () => void;
  historyCount: number;
}

const NAV_ITEMS: { id: PageId; label: string; icon: ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={17} strokeWidth={1.85} /> },
  { id: "compression", label: "Image Compression", icon: <ImageIcon size={17} strokeWidth={1.85} /> },
  { id: "fourier", label: "Fourier Analysis", icon: <Waves size={17} strokeWidth={1.85} /> },
  { id: "evaluation", label: "Mathematical Evaluation", icon: <Calculator size={17} strokeWidth={1.85} /> },
  { id: "results", label: "Results & Graphs", icon: <BarChart3 size={17} strokeWidth={1.85} /> },
  { id: "history", label: "Experiment History", icon: <History size={17} strokeWidth={1.85} /> },
];

export function SidebarNav({
  activePage,
  onSelectPage,
  health,
  healthStatus,
  onRefreshHealth,
  historyCount,
}: SidebarNavProps) {
  return (
    <aside className="sidebar" aria-label="Primary Navigation">
      <div className="brand-block">
        <div className="brand-icon" aria-hidden="true">
          <Activity size={18} strokeWidth={2.2} />
        </div>
        <div>
          <div className="brand-title">2D Fourier Compression</div>
          <div className="brand-subtitle">Applied Mathematics</div>
        </div>
      </div>

      <nav className="nav-list">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-btn ${activePage === item.id ? "active" : ""}`}
            onClick={() => onSelectPage(item.id)}
            aria-current={activePage === item.id ? "page" : undefined}
          >
            {item.icon}
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.id === "history" && historyCount > 0 && (
              <span className="nav-count">{historyCount}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="status-row">
          <span className="status-dot">
            <span className={`dot ${healthStatus}`} aria-hidden="true" />
            <span>
              {healthStatus === "online"
                ? "Backend Online"
                : healthStatus === "checking"
                ? "Checking API..."
                : "Backend Offline"}
            </span>
          </span>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={onRefreshHealth}
            aria-label="Refresh backend connection status"
            title="Refresh API status"
          >
            <RefreshCw size={12} />
          </button>
        </div>
        {health && (
          <div className="mono" style={{ fontSize: "0.71rem", color: "var(--text-muted)" }}>
            Python {health.python_version} · NumPy {health.numpy_version}
          </div>
        )}
      </div>
    </aside>
  );
}
