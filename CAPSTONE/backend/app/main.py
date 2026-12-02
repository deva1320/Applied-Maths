"""FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

from app.api.routes import compression, health, results
from app.core.config import settings
from app.core.exceptions import AppError
from app.core.logging import logger
from app.services.storage_service import result_store


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting %s v%s", settings.app_name, settings.app_version)
    yield
    result_store.clear_all()
    logger.info("Cleaned up temporary output store on shutdown")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Applied Mathematics Capstone API for 2D Fourier Transform digital image "
            "compression, conjugate-symmetric coefficient retention, and Parseval/PSNR evaluation."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"code": exc.code, "message": exc.message, "detail": exc.message},
        )

    @app.get("/", tags=["health"])
    async def root_status() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "status": "ok",
            "health": "/api/health",
        }

    app.include_router(health.router, prefix="/api")
    app.include_router(compression.router, prefix="/api")
    app.include_router(results.router, prefix="/api")
    return app


app = create_app()


if __name__ == "__main__":
    bind_host = os.environ.get("HOST", "0.0.0.0")
    bind_port = int(os.environ.get("PORT", settings.port))
    uvicorn.run("app.main:app", host=bind_host, port=bind_port)

