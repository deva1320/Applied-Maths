"""Domain-specific exceptions mapped to structured HTTP error responses."""


class AppError(Exception):
    """Base application error carrying HTTP status and machine-readable code."""

    def __init__(self, message: str, *, code: str = "app_error", status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class InvalidImageError(AppError):
    """Raised when uploaded file is corrupt, unsupported, or fails validation."""

    def __init__(self, message: str, *, code: str = "invalid_image", status_code: int = 400) -> None:
        super().__init__(message, code=code, status_code=status_code)


class PayloadTooLargeError(AppError):
    """Raised when uploaded file exceeds configured byte or dimension limits."""

    def __init__(self, message: str, *, code: str = "payload_too_large") -> None:
        super().__init__(message, code=code, status_code=413)


class ValidationParameterError(AppError):
    """Raised when compression parameters (e.g. retention percentage) are invalid."""

    def __init__(self, message: str, *, code: str = "invalid_parameter") -> None:
        super().__init__(message, code=code, status_code=422)


class ResultNotFoundError(AppError):
    """Raised when a requested result ID is missing or expired."""

    def __init__(self, result_id: str) -> None:
        super().__init__(
            f"Result '{result_id}' was not found or has expired from temporary storage.",
            code="result_not_found",
            status_code=404,
        )

