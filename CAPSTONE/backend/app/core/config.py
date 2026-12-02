"""Application settings loaded from environment variables with safe defaults."""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the Fourier compression API."""

    app_name: str = "Fourier Transform Image Compression API"
    app_version: str = "1.0.0"
    host: str = "127.0.0.1"
    port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_upload_size_bytes: int = 15 * 1024 * 1024  # 15 MiB
    max_image_dimension: int = 4096
    output_dir: str = "outputs"
    result_ttl_seconds: int = 3600
    max_cached_results: int = 50
    parseval_rel_tol: float = 1e-10
    parseval_abs_tol: float = 1e-8

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins and strip trailing slashes."""
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def resolved_output_dir(self) -> Path:
        """Resolve temporary output directory relative to backend root."""
        base = Path(__file__).resolve().parents[2]
        path = Path(self.output_dir)
        return path if path.is_absolute() else base / path


settings = Settings()

