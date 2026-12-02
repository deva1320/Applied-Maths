import { AlertCircle, CheckCircle2, Info } from "lucide-react";

interface StatusBannerProps {
  variant: "error" | "info" | "success";
  message: string;
}

export function StatusBanner({ variant, message }: StatusBannerProps) {
  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "success"
      ? CheckCircle2
      : Info;

  return (
    <div className={`banner ${variant}`} role={variant === "error" ? "alert" : "status"}>
      <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
      <div>{message}</div>
    </div>
  );
}

