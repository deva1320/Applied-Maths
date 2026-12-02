"""Structured logging configuration."""

import logging
import sys


def configure_logging(level: int = logging.INFO) -> logging.Logger:
    """Configure root application logger cleanly."""
    logger = logging.getLogger("fourier_compression")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
    logger.setLevel(level)
    return logger


logger = configure_logging()

