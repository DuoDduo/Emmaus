"""Entry point: builds the FastAPI app.

Run locally with `pnpm dev:api` (uvicorn app.main:app --reload --port 4000).
Interactive API docs: http://localhost:4000/docs
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import ROUTERS
from app.clients.livekit import create_livekit
from app.clients.storage import create_r2
from app.clients.supabase import create_supabase
from app.core.config import get_settings
from app.core.errors import register_error_handlers


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Creates the outside-service clients once, and closes them on shutdown."""
    settings = get_settings()
    app.state.db = await create_supabase(settings)
    app.state.livekit = create_livekit(settings)
    app.state.r2 = create_r2(settings) if settings.recordings_enabled else None
    yield
    await app.state.livekit.aclose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Emmaus API",
        description="Sessions, room tokens, recordings, quizzes and reminders.",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.web_origin],
        allow_methods=["*"],
        allow_headers=["Authorization", "Content-Type", "X-Guest-Key"],
    )
    register_error_handlers(app)
    # Accept "api", "/api" or "/api/"; empty means routes sit at the root.
    cleaned = settings.api_prefix.strip().strip("/")
    prefix = f"/{cleaned}" if cleaned else ""
    for router in ROUTERS:
        app.include_router(router, prefix=prefix)

    return app


app = create_app()
