import { useCallback, useEffect, useState } from "react";
import type {
  CompressionResult,
  ExperimentResult,
  HealthResponse,
  HistoryEntry,
  ImageSourceKind,
  PageId,
  ProcessingMode,
  UploadedImageState,
} from "./types/fourier";
import {
  checkBackendHealth,
  compressImage,
  runExperiment,
} from "./services/apiClient";
import { useSessionHistory } from "./hooks/useSessionHistory";
import {
  fetchPrimarySampleFile,
  PRIMARY_SAMPLE_LABEL,
} from "./utils/primarySample";
import { SidebarNav } from "./components/SidebarNav";
import { TopHeader } from "./components/TopHeader";
import { DashboardPage } from "./pages/DashboardPage";
import { CompressionPage } from "./pages/CompressionPage";
import { FourierAnalysisPage } from "./pages/FourierAnalysisPage";
import { EvaluationPage } from "./pages/EvaluationPage";
import { ResultsGraphsPage } from "./pages/ResultsGraphsPage";
import { HistoryPage } from "./pages/HistoryPage";

export default function App() {
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthStatus, setHealthStatus] = useState<"checking" | "online" | "offline">("checking");

  const [uploaded, setUploaded] = useState<UploadedImageState | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isLoadingPrimary, setIsLoadingPrimary] = useState(false);

  const [processingMode, setProcessingMode] = useState<ProcessingMode>("grayscale");
  const [retentionPct, setRetentionPct] = useState<number>(10);

  const [isCompressing, setIsCompressing] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<CompressionResult | null>(null);
  const [resultSourceKind, setResultSourceKind] = useState<ImageSourceKind | null>(null);

  const [isRunningExperiment, setIsRunningExperiment] = useState(false);
  const [experimentError, setExperimentError] = useState<string | null>(null);
  const [currentExperiment, setCurrentExperiment] = useState<ExperimentResult | null>(null);
  const [experimentSourceKind, setExperimentSourceKind] = useState<ImageSourceKind | null>(null);

  const { history, addHistoryEntry, clearHistory } = useSessionHistory();

  const refreshHealth = useCallback(async () => {
    setHealthStatus("checking");
    try {
      const h = await checkBackendHealth();
      setHealth(h);
      setHealthStatus("online");
    } catch {
      setHealth(null);
      setHealthStatus("offline");
    }
  }, []);

  const loadImageFile = useCallback(
    (file: File, sourceKind: ImageSourceKind, sourceLabel: string) => {
      setUploadError(null);
      setCompressError(null);
      setExperimentError(null);
      setCurrentResult(null);
      setResultSourceKind(null);
      setCurrentExperiment(null);
      setExperimentSourceKind(null);

      const previewUrl = URL.createObjectURL(file);
      const probe = new Image();
      probe.onload = () => {
        setUploaded({
          file,
          previewUrl,
          naturalWidth: probe.naturalWidth,
          naturalHeight: probe.naturalHeight,
          sourceKind,
          sourceLabel,
        });
      };
      probe.onerror = () => {
        URL.revokeObjectURL(previewUrl);
        setUploadError(
          "Browser could not preview this file as a valid image. Please select a valid PNG, JPG, or JPEG file."
        );
      };
      probe.src = previewUrl;
    },
    []
  );

  const handleUsePrimarySample = useCallback(async () => {
    setIsLoadingPrimary(true);
    setUploadError(null);
    try {
      const file = await fetchPrimarySampleFile();
      loadImageFile(file, "primary", PRIMARY_SAMPLE_LABEL);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to load Primary Capstone Sample."
      );
    } finally {
      setIsLoadingPrimary(false);
    }
  }, [loadImageFile]);

  useEffect(() => {
    refreshHealth();
    handleUsePrimarySample();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (uploaded?.previewUrl) {
        URL.revokeObjectURL(uploaded.previewUrl);
      }
    };
  }, [uploaded]);

  const handleSelectFile = useCallback(
    (file: File) => {
      loadImageFile(file, "uploaded", "User-uploaded image");
    },
    [loadImageFile]
  );

  const handleRunCompression = useCallback(async () => {
    if (!uploaded) return;
    setIsCompressing(true);
    setCompressError(null);
    try {
      const res = await compressImage(uploaded.file, retentionPct, processingMode);
      setCurrentResult(res);
      setResultSourceKind(uploaded.sourceKind);
      addHistoryEntry({
        id: res.result_id,
        kind: "single",
        timestamp: res.timestamp,
        filename: res.input_metadata.filename,
        sourceKind: uploaded.sourceKind,
        width: res.input_metadata.width,
        height: res.input_metadata.height,
        processingMode: res.input_metadata.processing_mode,
        summaryRetention: `${res.compression.requested_retention_pct}%`,
        singleResult: res,
      });
    } catch (err) {
      setCompressError(
        err instanceof Error ? err.message : "Failed to run Fourier compression."
      );
    } finally {
      setIsCompressing(false);
    }
  }, [uploaded, retentionPct, processingMode, addHistoryEntry]);

  const handleRunExperiment = useCallback(
    async (retentions: number[]) => {
      if (!uploaded) return;
      setIsRunningExperiment(true);
      setExperimentError(null);
      try {
        const exp = await runExperiment(uploaded.file, retentions, processingMode);
        setCurrentExperiment(exp);
        setExperimentSourceKind(uploaded.sourceKind);
        if (exp.results.length > 0) {
          setCurrentResult(exp.results[0]);
          setResultSourceKind(uploaded.sourceKind);
        }
        addHistoryEntry({
          id: exp.experiment_id,
          kind: "experiment",
          timestamp: exp.timestamp,
          filename: exp.input_metadata.filename,
          sourceKind: uploaded.sourceKind,
          width: exp.input_metadata.width,
          height: exp.input_metadata.height,
          processingMode: exp.input_metadata.processing_mode,
          summaryRetention: `${exp.requested_retentions.join("%, ")}%`,
          experimentResult: exp,
        });
      } catch (err) {
        setExperimentError(
          err instanceof Error ? err.message : "Failed to execute multi-retention experiment."
        );
      } finally {
        setIsRunningExperiment(false);
      }
    },
    [uploaded, processingMode, addHistoryEntry]
  );

  const handleLoadHistoryEntry = useCallback((entry: HistoryEntry) => {
    const srcKind = entry.sourceKind ?? "uploaded";
    if (entry.kind === "single" && entry.singleResult) {
      setCurrentResult(entry.singleResult);
      setResultSourceKind(srcKind);
      setActivePage("evaluation");
    } else if (entry.kind === "experiment" && entry.experimentResult) {
      setCurrentExperiment(entry.experimentResult);
      setExperimentSourceKind(srcKind);
      if (entry.experimentResult.results.length > 0) {
        setCurrentResult(entry.experimentResult.results[0]);
        setResultSourceKind(srcKind);
      }
      setActivePage("results");
    }
  }, []);

  return (
    <div className="app-shell">
      <SidebarNav
        activePage={activePage}
        onSelectPage={setActivePage}
        health={health}
        healthStatus={healthStatus}
        onRefreshHealth={refreshHealth}
        historyCount={history.length}
      />

      <div className="workspace-column">
        <TopHeader
          activePage={activePage}
          health={health}
          healthStatus={healthStatus}
          historyCount={history.length}
        />

        <main className="main-area">
          {activePage === "dashboard" && (
            <DashboardPage
              health={health}
              healthStatus={healthStatus}
              uploaded={uploaded}
              isLoadingPrimary={isLoadingPrimary}
              onUsePrimarySample={handleUsePrimarySample}
              onSelectFile={handleSelectFile}
              processingMode={processingMode}
              onChangeMode={setProcessingMode}
              retentionPct={retentionPct}
              onChangeRetention={setRetentionPct}
              isRunning={isCompressing}
              runError={compressError}
              result={currentResult}
              resultSourceKind={resultSourceKind}
              onRunCompression={handleRunCompression}
              history={history}
              onNavigate={setActivePage}
              onLoadHistoryEntry={handleLoadHistoryEntry}
            />
          )}

          {activePage === "compression" && (
            <CompressionPage
              uploaded={uploaded}
              uploadError={uploadError}
              isLoadingPrimary={isLoadingPrimary}
              onSelectFile={handleSelectFile}
              onUsePrimarySample={handleUsePrimarySample}
              processingMode={processingMode}
              onChangeMode={setProcessingMode}
              retentionPct={retentionPct}
              onChangeRetention={setRetentionPct}
              isRunning={isCompressing}
              runError={compressError}
              result={currentResult}
              resultSourceKind={resultSourceKind}
              onRunCompression={handleRunCompression}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "fourier" && (
            <FourierAnalysisPage
              result={currentResult}
              resultSourceKind={resultSourceKind}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "evaluation" && (
            <EvaluationPage
              result={currentResult}
              resultSourceKind={resultSourceKind}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "results" && (
            <ResultsGraphsPage
              uploaded={uploaded}
              processingMode={processingMode}
              experiment={currentExperiment}
              experimentSourceKind={experimentSourceKind}
              selectedComparisonResult={currentResult}
              onSelectComparisonResult={(res) => {
                setCurrentResult(res);
                setResultSourceKind(experimentSourceKind ?? uploaded?.sourceKind ?? "uploaded");
              }}
              isRunning={isRunningExperiment}
              isLoadingPrimary={isLoadingPrimary}
              error={experimentError}
              onRunExperiment={handleRunExperiment}
              onUsePrimarySample={handleUsePrimarySample}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "history" && (
            <HistoryPage
              history={history}
              onLoadEntry={handleLoadHistoryEntry}
              onClearHistory={clearHistory}
            />
          )}
        </main>
      </div>
    </div>
  );
}
