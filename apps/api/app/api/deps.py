"""Shared FastAPI dependencies: clients, settings and the signed-in member.

Routes ask for what they need with the Annotated aliases at the bottom,
e.g. `async def handler(db: Db, user: CurrentUser)`.
"""

from typing import Annotated, Any

from fastapi import Depends, Header, Request
from livekit import api
from supabase import AsyncClient

from app.core.config import Settings, get_settings
from app.core.constants import MemberRole
from app.core.errors import AppError
from app.schemas.common import AuthUser

# Clients are created once at start-up (see app/main.py) and kept on app.state.


def get_db(request: Request) -> AsyncClient:
    return request.app.state.db


def get_livekit(request: Request) -> api.LiveKitAPI:
    return request.app.state.livekit


def get_r2(request: Request) -> Any:
    return request.app.state.r2


async def get_current_user(
    request: Request, authorization: Annotated[str | None, Header()] = None
) -> AuthUser:
    """Checks the Supabase access token in `Authorization: Bearer <token>`
    and loads the member's profile."""
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not token:
        raise AppError(401, "Please sign in to continue")

    db = get_db(request)
    try:
        auth = await db.auth.get_user(token)
    except Exception as exc:
        raise AppError(401, "Your sign-in has expired") from exc
    if auth is None or auth.user is None:
        raise AppError(401, "Your sign-in has expired")

    result = await (
        db.table("profiles").select("id, role, display_name").eq("id", auth.user.id).execute()
    )
    if not result.data:
        raise AppError(403, "No member profile found for this account")
    return AuthUser.model_validate(result.data[0])


ROLE_RANK: dict[MemberRole, int] = {"member": 0, "leader": 1, "admin": 2}


def require_role(minimum: MemberRole):
    """A dependency that lets the request through only for `minimum` role or above."""

    async def check(user: Annotated[AuthUser, Depends(get_current_user)]) -> AuthUser:
        if ROLE_RANK[user.role] < ROLE_RANK[minimum]:
            raise AppError(403, f"Only a {minimum} can do this")
        return user

    return check


Db = Annotated[AsyncClient, Depends(get_db)]
LiveKit = Annotated[api.LiveKitAPI, Depends(get_livekit)]
R2 = Annotated[Any, Depends(get_r2)]
AppSettings = Annotated[Settings, Depends(get_settings)]
CurrentUser = Annotated[AuthUser, Depends(get_current_user)]
Leader = Annotated[AuthUser, Depends(require_role("leader"))]
Admin = Annotated[AuthUser, Depends(require_role("admin"))]
