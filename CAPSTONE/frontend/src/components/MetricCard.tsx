import type { ReactNode } from "react";

interface MetricCardProps {
  label: string;
  value: string;
  note?: string;
  badge?: ReactNode;
  icon?: ReactNode;
}

export function MetricCard({ label, value, note, badge, icon }: MetricCardProps) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span className="metric-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {icon}
          {label}
        </span>
        {badge}
      </div>
      <div className="metric-value">{value}</div>
      {note && <div className="metric-note">{note}</div>}
    </div>
  );
}
