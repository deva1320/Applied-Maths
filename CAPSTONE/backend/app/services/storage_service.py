"""Bounded temporary storage for generated compression outputs and experiments."""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass
import json
from pathlib import Path
import re
import shutil
import threading
import time
from typing import Dict, Optional
import uuid

from app.core.config import settings
from app.core.exceptions import ResultNotFoundError
from app.schemas.compression import CompressionResponse, ExperimentResponse


UUID_HEX_RE = re.compile(r"^[0-9a-f]{32}$")


def _validate_hex_id(identifier: str) -> str:
    if not UUID_HEX_RE.match(identifier):
        raise ResultNotFoundError(identifier)
    return identifier


@dataclass
class StoredResultEntry:
    result_id: str
    created_at: float
    response: CompressionResponse
    directory: Path


@dataclass
class StoredExperimentEntry:
    experiment_id: str
    created_at: float
    response: ExperimentResponse


class TemporaryResultStore:
    """Thread-safe bounded TTL store backed by temporary output directories."""

    def __init__(
        self,
        output_dir: Optional[Path] = None,
        ttl_seconds: Optional[int] = None,
        max_entries: Optional[int] = None,
    ) -> None:
        self._output_dir = output_dir or settings.resolved_output_dir
        self._ttl_seconds = ttl_seconds or settings.result_ttl_seconds
        self._max_entries = max_entries or settings.max_cached_results
        self._lock = threading.Lock()
        self._results: OrderedDict[str, StoredResultEntry] = OrderedDict()
        self._experiments: OrderedDict[str, StoredExperimentEntry] = OrderedDict()
        self._output_dir.mkdir(parents=True, exist_ok=True)

    def _cleanup_expired_locked(self, now: float) -> None:
        expired_ids = [
            rid
            for rid, entry in self._results.items()
            if (now - entry.created_at) > self._ttl_seconds
        ]
        for rid in expired_ids:
            entry = self._results.pop(rid)
            shutil.rmtree(entry.directory, ignore_errors=True)

        while len(self._results) > self._max_entries:
            _, evicted = self._results.popitem(last=False)
            shutil.rmtree(evicted.directory, ignore_errors=True)

        expired_exp_ids = [
            eid
            for eid, entry in self._experiments.items()
            if (now - entry.created_at) > self._ttl_seconds
        ]
        for eid in expired_exp_ids:
            self._experiments.pop(eid, None)

        while len(self._experiments) > self._max_entries:
            self._experiments.popitem(last=False)

    def save_result(
        self,
        result_id: str,
        response: CompressionResponse,
        *,
        original_png: bytes,
        reconstructed_png: bytes,
        spectrum_png: bytes,
        mask_png: bytes,
    ) -> None:
        rid = _validate_hex_id(result_id)
        now = time.monotonic()

        with self._lock:
            self._cleanup_expired_locked(now)
            entry_dir = (self._output_dir / rid).resolve()
            # Ensure target directory stays strictly within output_dir
            if entry_dir.parent != self._output_dir.resolve():
                raise ValueError("Invalid temporary output path.")
            entry_dir.mkdir(parents=True, exist_ok=True)

            (entry_dir / "original.png").write_bytes(original_png)
            (entry_dir / "reconstructed.png").write_bytes(reconstructed_png)
            (entry_dir / "spectrum.png").write_bytes(spectrum_png)
            (entry_dir / "mask.png").write_bytes(mask_png)
            (entry_dir / "report.json").write_text(
                json.dumps(response.model_dump(mode="json"), indent=2),
                encoding="utf-8",
            )

            self._results[rid] = StoredResultEntry(
                result_id=rid,
                created_at=now,
                response=response,
                directory=entry_dir,
            )
            self._cleanup_expired_locked(now)

    def get_result(self, result_id: str) -> CompressionResponse:
        rid = _validate_hex_id(result_id)
        now = time.monotonic()
        with self._lock:
            self._cleanup_expired_locked(now)
            entry = self._results.get(rid)
            if entry is None:
                raise ResultNotFoundError(rid)
            self._results.move_to_end(rid)
            return entry.response

    def get_artifact_bytes(self, result_id: str, artifact_name: str) -> bytes:
        allowed = {"original.png", "reconstructed.png", "spectrum.png", "mask.png"}
        if artifact_name not in allowed:
            raise ResultNotFoundError(result_id)
        rid = _validate_hex_id(result_id)
        now = time.monotonic()
        with self._lock:
            self._cleanup_expired_locked(now)
            entry = self._results.get(rid)
            if entry is None:
                raise ResultNotFoundError(rid)
            self._results.move_to_end(rid)
            file_path = entry.directory / artifact_name
            if not file_path.is_file():
                raise ResultNotFoundError(rid)
            return file_path.read_bytes()

    def save_experiment(self, response: ExperimentResponse) -> None:
        eid = _validate_hex_id(response.experiment_id)
        now = time.monotonic()
        with self._lock:
            self._cleanup_expired_locked(now)
            self._experiments[eid] = StoredExperimentEntry(
                experiment_id=eid,
                created_at=now,
                response=response,
            )
            self._cleanup_expired_locked(now)

    def get_experiment(self, experiment_id: str) -> ExperimentResponse:
        eid = _validate_hex_id(experiment_id)
        now = time.monotonic()
        with self._lock:
            self._cleanup_expired_locked(now)
            entry = self._experiments.get(eid)
            if entry is None:
                raise ResultNotFoundError(eid)
            self._experiments.move_to_end(eid)
            return entry.response

    def new_id(self) -> str:
        return uuid.uuid4().hex

    def clear_all(self) -> None:
        """Remove all temporary artifacts (used in tests or shutdown)."""
        with self._lock:
            for entry in self._results.values():
                shutil.rmtree(entry.directory, ignore_errors=True)
            self._results.clear()
            self._experiments.clear()


result_store = TemporaryResultStore()

