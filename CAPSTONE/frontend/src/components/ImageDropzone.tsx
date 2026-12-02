import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { FileImage, RotateCcw, UploadCloud } from "lucide-react";
import type { UploadedImageState } from "../types/fourier";
import { formatBytes } from "../utils/formatters";

interface ImageDropzoneProps {
  uploaded: UploadedImageState | null;
  onSelectFile: (file: File) => void;
  onUsePrimarySample: () => void;
  isLoadingPrimary?: boolean;
  disabled?: boolean;
  errorMessage?: string | null;
}

export function ImageDropzone({
  uploaded,
  onSelectFile,
  onUsePrimarySample,
  isLoadingPrimary = false,
  disabled = false,
  errorMessage,
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (disabled || !files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = "";
  };

  return (
    <div className="stack-md">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload PNG, JPG, or JPEG image"
        className={`dropzone ${dragging ? "dragging" : ""}`}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,image/png,image/jpeg"
          onChange={handleChange}
          style={{ display: "none" }}
        />
        <UploadCloud
          size={24}
          strokeWidth={1.8}
          style={{ color: "var(--accent)", marginBottom: 6 }}
        />
        <div style={{ fontWeight: 600, fontSize: "0.91rem", color: "var(--text-primary)" }}>
          Drag &amp; drop PNG or JPEG, or click to browse
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: "0.77rem", marginTop: 3 }}>
          PNG, JPG, JPEG · Max 15 MB · Max 4096 × 4096 px
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onUsePrimarySample}
          disabled={disabled || isLoadingPrimary}
        >
          <RotateCcw size={13} />
          {isLoadingPrimary ? "Loading Sample..." : "Use Primary Sample"}
        </button>
        <button
          type="button"
          className="btn btn-tertiary btn-sm"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          <FileImage size={13} /> Upload Image
        </button>
      </div>

      {errorMessage && (
        <div className="banner error" role="alert">
          <span>{errorMessage}</span>
        </div>
      )}

      {uploaded && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid var(--border)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          <img
            src={uploaded.previewUrl}
            alt={`Preview of ${uploaded.file.name}`}
            style={{
              width: 68,
              height: 68,
              objectFit: "contain",
              borderRadius: 6,
              border: "1px solid var(--border)",
              background: "var(--bg-surface)",
            }}
          />
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                {uploaded.file.name}
              </span>
              <span className={`badge ${uploaded.sourceKind === "primary" ? "info" : "neutral"}`}>
                {uploaded.sourceKind === "primary" ? "Primary Capstone Sample" : "Uploaded Image"}
              </span>
            </div>
            <div
              className="mono"
              style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: 3 }}
            >
              {uploaded.naturalWidth} × {uploaded.naturalHeight} px ·{" "}
              {formatBytes(uploaded.file.size)} · {uploaded.file.type || "image"}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            Replace Image
          </button>
        </div>
      )}
    </div>
  );
}
