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

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def not_found(thing: str) -> AppError:
    return AppError(404, f"{thing} not found")


def _error(status_code: int, message: str, **extra: object) -> JSONResponse:
    body = {"error": {"message": message, **extra}}
    return JSONResponse(status_code=status_code, content=jsonable_encoder(body))


def register_error_handlers(app: FastAPI) -> None:
    """Turns every kind of error into the shared shape."""

    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return _error(exc.status_code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        return _error(422, "Some fields are not valid", issues=exc.errors())

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return _error(exc.status_code, str(exc.detail))

    @app.exception_handler(Exception)
    async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
        # Details go to the log, never to the caller.
        logger.exception("Unexpected error", exc_info=exc)
        return _error(500, "Something went wrong. Please try again.")
