"""Session share links: anyone may look at one; signed-in people accept it."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path

from app.api.deps import CurrentUser, Db, get_current_user
from app.schemas.session_link import SessionLinkAccepted, SessionLinkPreview
from app.services import session_links

Token = Annotated[str, Path(min_length=16, max_length=100)]

public_router = APIRouter(prefix="/public/session-links", tags=["Public"])
router = APIRouter(
    prefix="/session-links", tags=["Sessions"], dependencies=[Depends(get_current_user)]
)


@public_router.get("/{token}", response_model=SessionLinkPreview)
async def preview_link(token: Token, db: Db):
    """The church and the session a share link points to. No sign-in needed."""
    return await session_links.preview(db, token)


@router.post("/{token}/accept", response_model=SessionLinkAccepted)
async def accept_link(token: Token, user: CurrentUser, db: Db):
    """Say you are coming. Someone who is not a member joins the church as a member."""
    return await session_links.accept(db, token, user)
