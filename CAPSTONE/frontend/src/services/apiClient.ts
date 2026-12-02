import type {
  CompressionResult,
  ExperimentResult,
  HealthResponse,
  ProcessingMode,
} from "../types/fourier";

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export class ApiError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = "api_error") {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function resolveApiUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 60000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "Request timed out while waiting for the Fourier backend.",
        408,
        "timeout"
      );
    }
    throw new ApiError(
      `Cannot connect to the backend service${API_BASE_URL ? ` at ${API_BASE_URL}` : ""}. Ensure FastAPI/Uvicorn is running.`,
      0,
      "backend_unavailable"
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (response.ok) {
    return (await response.json()) as T;
  }

  let message = `Request failed with status ${response.status}.`;
  let code = "http_error";
  try {
    const errBody = await response.json();
    if (typeof errBody?.message === "string") {
      message = errBody.message;
    } else if (typeof errBody?.detail === "string") {
      message = errBody.detail;
    } else if (Array.isArray(errBody?.detail) && errBody.detail.length > 0) {
      message = errBody.detail.map((d: { msg?: string }) => d.msg ?? "Invalid input").join("; ");
    }
    if (typeof errBody?.code === "string") {
      code = errBody.code;
    }
  } catch {
    // Fallback to HTTP status message
  }
  throw new ApiError(message, response.status, code);
}

export async function checkBackendHealth(): Promise<HealthResponse> {
  const response = await fetchWithTimeout(resolveApiUrl("/api/health"), {}, 8000);
  return parseJsonOrThrow<HealthResponse>(response);
}

export async function compressImage(
  file: File,
  retentionPct: number,
  processingMode: ProcessingMode
): Promise<CompressionResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("retention_pct", String(retentionPct));
  formData.append("processing_mode", processingMode);

  const response = await fetchWithTimeout(
    resolveApiUrl("/api/compress"),
    { method: "POST", body: formData },
    60000
  );
  return parseJsonOrThrow<CompressionResult>(response);
}

export async function runExperiment(
  file: File,
  retentionPercentages: number[],
  processingMode: ProcessingMode
): Promise<ExperimentResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("retention_percentages", JSON.stringify(retentionPercentages));
  formData.append("processing_mode", processingMode);

  const response = await fetchWithTimeout(
    resolveApiUrl("/api/experiment"),
    { method: "POST", body: formData },
    120000
  );
  return parseJsonOrThrow<ExperimentResult>(response);
}

export async function downloadFromApi(relativeUrl: string, fallbackFilename: string): Promise<void> {
  const response = await fetchWithTimeout(resolveApiUrl(relativeUrl), {}, 30000);
  if (!response.ok) {
    await parseJsonOrThrow(response);
  }
  const blob = await response.blob();
  const contentDisp = response.headers.get("Content-Disposition") ?? "";
  const match = contentDisp.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

