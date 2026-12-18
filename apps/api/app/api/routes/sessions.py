from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime

from app.api.deps import AppSettings, CurrentUser, Db, Leader, get_current_user
from app.schemas.session import JoinToken, Session, SessionCreate
from app.services import sessions as service
from app.services.room import create_room_token

# Sign-in is checked first, before any other dependency runs.
router = APIRouter(prefix="/sessions", tags=["Sessions"], dependencies=[Depends(get_current_user)])


@router.get("", response_model=list[Session])
async def list_sessions(
    db: Db,
    _user: CurrentUser,
    start: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    end: Annotated[AwareDatetime | None, Query(alias="to")] = None,
):
    """Upcoming and live sessions, soonest first."""
    return await service.list_sessions(db, start, end)


@router.post("", response_model=Session, status_code=201)
async def create_session(body: SessionCreate, db: Db, leader: Leader):
    """Schedule a new session (leaders)."""
    return await service.create_session(db, body, leader.id)


@router.get("/{session_id}", response_model=Session)
async def get_session(session_id: UUID, db: Db, _user: CurrentUser):
    return await service.get_session(db, session_id)


@router.post("/{session_id}/cancel", status_code=204)
async def cancel_session(session_id: UUID, db: Db, _leader: Leader) -> None:
    """Take a session off the schedule (leaders)."""
    await service.cancel_session(db, session_id)


@router.post("/{session_id}/join", response_model=JoinToken)
async def join_session(session_id: UUID, db: Db, user: CurrentUser, settings: AppSettings):
    """Returns a LiveKit token for this member."""
    session = await service.join_session(db, session_id, user.id, user.is_leader)
    return create_room_token(settings, user, session["room_name"], session["kind"])
