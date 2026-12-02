"""Health and system status route."""

from fastapi import APIRouter

from app.core.config import settings
from app.schemas.compression import HealthResponse
from app.services.compression_service import get_software_versions


router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Return service health status, library versions, and upload limits."""
    versions = get_software_versions()
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        python_version=versions["python"],
        numpy_version=versions["numpy"],
        pillow_version=versions["pillow"],
        fastapi_version=versions["fastapi"],
        max_upload_size_bytes=settings.max_upload_size_bytes,
        max_image_dimension=settings.max_image_dimension,
    )

