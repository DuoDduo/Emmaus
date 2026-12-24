"""One error shape for every response: {"error": {"message": "..."}}.

`message` is written for people, so the web app can show it as it is.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("emmaus.api")


class AppError(Exception):
    """An expected error with an HTTP status, raised by services and dependencies."""

    def __init__(self, status_code: int, message: str, code: str | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code  # a short machine-readable reason, when the website acts on it


def not_found(thing: str) -> AppError:
    return AppError(404, f"{thing} not found")


def _error(status_code: int, message: str, **extra: object) -> JSONResponse:
    body = {"error": {"message": message, **extra}}
    return JSONResponse(status_code=status_code, content=jsonable_encoder(body))


def register_error_handlers(app: FastAPI) -> None:
    """Turns every kind of error into the shared shape."""

    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        if exc.code:
            return _error(exc.status_code, exc.message, code=exc.code)
        return _error(exc.status_code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        # What was typed is left out: it could be sent on to a log along with the error.
        issues = [{key: issue[key] for key in ("type", "loc", "msg")} for issue in exc.errors()]
        return _error(422, "Some fields are not valid", issues=issues)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return _error(exc.status_code, str(exc.detail))

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
        # Details go to the log and the staff console's error log, never to the caller.
        logger.exception("Unexpected error", exc_info=exc)
        await _record_for_staff(request, exc)
        return _error(500, "Something went wrong. Please try again.")


async def _record_for_staff(request: Request, exc: Exception) -> None:
    """Adds the error to the staff console. Never raises."""
    try:
        from app.core.config import get_settings
        from app.services import app_errors

        db = getattr(request.app.state, "db", None)
        if db is None:
            return
        route = request.scope.get("route")
        location = f"{request.method} {getattr(route, 'path', request.url.path)}"
        await app_errors.record(
            db,
            source="api",
            kind=type(exc).__name__,
            message=str(exc) or type(exc).__name__,
            location=location,
            detail=_trace(exc),
            profile_id=getattr(request.state, "profile_id", None),
            web_origin=get_settings().web_origin,
        )
    except Exception:
        logger.exception("Could not record the error for staff")


def _trace(exc: BaseException) -> str:
    import traceback

    return "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))
