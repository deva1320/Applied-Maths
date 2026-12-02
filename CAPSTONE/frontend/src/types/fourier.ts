export type ProcessingMode = "grayscale" | "rgb";

export type PageId =
  | "dashboard"
  | "compression"
  | "fourier"
  | "evaluation"
  | "results"
  | "history";

export interface HealthResponse {
  status: string;
  app_name: string;
  version: string;
  python_version: string;
  numpy_version: string;
  pillow_version: string;
  fastapi_version: string;
  max_upload_size_bytes: number;
  max_image_dimension: number;
}

export interface InputMetadata {
  filename: string;
  detected_format: string;
  original_mode: string;
  processing_mode: ProcessingMode;
  width: number;
  height: number;
  channels_processed: number;
  file_size_bytes: number;
}

export interface CompressionStats {
  requested_retention_pct: number;
  actual_retention_pct: number;
  total_coefficients: number;
  retained_coefficients: number;
  coefficient_reduction_ratio: number;
  coefficient_reduction_pct: number;
  energy_retention_pct: number;
  retained_spectral_energy: number;
}

export interface QualityMetrics {
  mse: number;
  psnr_db: number | null;
  psnr_is_infinite: boolean;
  psnr_display: string;
  max_imag_residual: number;
}

export interface ParsevalMetrics {
  spatial_energy: number;
  frequency_energy_unnormalized: number;
  frequency_energy_normalized: number;
  absolute_error: number;
  relative_error: number;
  tolerance_rel: number;
  tolerance_abs: number;
  passed: boolean;
}

export interface TimingMetrics {
  fft_time_ms: number;
  selection_time_ms: number;
  ifft_time_ms: number;
  evaluation_time_ms: number;
  total_processing_time_ms: number;
}

export interface ResultUrls {
  result: string;
  original_image: string;
  reconstructed_image: string;
  spectrum_image: string;
  mask_image: string;
  download_json: string;
  download_csv: string;
}

export interface CompressionResult {
  result_id: string;
  timestamp: string;
  software_versions: Record<string, string>;
  input_metadata: InputMetadata;
  compression: CompressionStats;
  quality: QualityMetrics;
  parseval: ParsevalMetrics;
  timings: TimingMetrics;
  urls: ResultUrls;
}

export interface ExperimentUrls {
  download_json: string;
  download_csv: string;
}

export interface ExperimentResult {
  experiment_id: string;
  timestamp: string;
  software_versions: Record<string, string>;
  input_metadata: InputMetadata;
  requested_retentions: number[];
  results: CompressionResult[];
  urls: ExperimentUrls;
}

export type ImageSourceKind = "primary" | "uploaded";

export interface UploadedImageState {
  file: File;
  previewUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  sourceKind: ImageSourceKind;
  sourceLabel: string;
}

export interface HistoryEntry {
  id: string;
  kind: "single" | "experiment";
  timestamp: string;
  filename: string;
  sourceKind: ImageSourceKind;
  width: number;
  height: number;
  processingMode: ProcessingMode;
  summaryRetention: string;
  singleResult?: CompressionResult;
  experimentResult?: ExperimentResult;
}

