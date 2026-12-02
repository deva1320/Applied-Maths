import { useCallback, useEffect, useState } from "react";
import type { HistoryEntry } from "../types/fourier";

const STORAGE_KEY = "fourier_capstone_session_history_v1";

function loadInitialHistory(): HistoryEntry[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function useSessionHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(loadInitialHistory);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [history]);

  const addHistoryEntry = useCallback((entry: HistoryEntry) => {
    setHistory((prev) => [entry, ...prev].slice(0, 30));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return { history, addHistoryEntry, clearHistory };
}

