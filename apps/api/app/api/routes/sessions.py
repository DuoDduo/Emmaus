from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime

from app.api.deps import AppSettings, Db, OrgLeader, OrgMember, get_current_user
from app.core.errors import AppError
from app.schemas.registration import Registrant, RegistrationStatus
from app.schemas.room import JoinResult
from app.schemas.session import Session, SessionCreate, SessionUpdate
from app.services import live_room, registrations, reminders
from app.services import sessions as service
from app.services.room import create_room_token

router = APIRouter(
    prefix="/orgs/{org_slug}/sessions",
    tags=["Sessions"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[Session])
async def list_sessions(
    ctx: OrgMember,
    db: Db,
    start: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    end: Annotated[AwareDatetime | None, Query(alias="to")] = None,
):
    """This church's upcoming and live sessions, soonest first."""
    return await service.list_sessions(db, ctx.org_id, start, end)


@router.post("", response_model=Session, status_code=201)
async def create_session(body: SessionCreate, ctx: OrgLeader, db: Db):
    """Schedule a new session (leaders)."""
    return await service.create_session(db, ctx.org_id, body, ctx.user.id)


@router.get("/{session_id}", response_model=Session)
async def get_session(session_id: UUID, ctx: OrgMember, db: Db):
    return await service.get_session(db, ctx.org_id, session_id)


@router.patch("/{session_id}", response_model=Session)
async def update_session(session_id: UUID, body: SessionUpdate, ctx: OrgLeader, db: Db):
    """Change a scheduled session (leaders). Moving it moves members' reminders."""
    session, moved = await service.update_session(db, ctx.org_id, session_id, body)
    if moved:
        await reminders.reschedule_for_session(db, ctx.org_id, session_id, session.starts_at)
    return session


@router.post("/{session_id}/cancel", status_code=204)
async def cancel_session(
    session_id: UUID,
    ctx: OrgLeader,
    db: Db,
    settings: AppSettings,
    following: bool = False,
) -> None:
    """Take a session off the schedule (leaders). Reminders are cancelled.

    With ?following=true, every later session of a weekly series goes too.
    """
    if following:
        cancelled = await service.cancel_following(db, ctx.org_id, session_id)
    else:
        cancelled = [await service.cancel_session(db, ctx.org_id, session_id)]
    for session in cancelled:
        await reminders.cancel_for_session(db, ctx.org, session, settings.web_origin)


@router.post("/{session_id}/end", status_code=204)
async def end_session(session_id: UUID, ctx: OrgLeader, db: Db) -> None:
    """End a live session (leaders)."""
    await service.end_session(db, ctx.org_id, session_id)


@router.post("/{session_id}/join", response_model=JoinResult)
async def join_session(session_id: UUID, ctx: OrgMember, db: Db, settings: AppSettings):
    """A LiveKit token for this member, or `waiting` until a leader admits them.

    The waiting room is enforced here: no token is issued before admission.
    """
    is_leader = ctx.at_least("leader")
    session = await service.get_session_row(db, ctx.org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    if await live_room.admit_or_wait(db, ctx.org_id, session, ctx.user.id, is_leader) == "waiting":
        return JoinResult(status="waiting")
    session = await service.join_session(db, ctx.org_id, session_id, ctx.user.id, is_leader)
    token = create_room_token(settings, ctx.user, ctx.role, session["room_name"], session["kind"])
    return JoinResult(status="admitted", token=token.token, url=token.url)


@router.get("/{session_id}/registration", response_model=RegistrationStatus)
async def registration_status(session_id: UUID, ctx: OrgMember, db: Db):
    """Places taken and whether you have one."""
    return await registrations.status(db, ctx.org_id, session_id, ctx.user.id)


@router.put("/{session_id}/registration", response_model=RegistrationStatus)
async def register(session_id: UUID, ctx: OrgMember, db: Db):
    """Say you are coming. 409 when the session is full."""
    return await registrations.register(db, ctx.org_id, session_id, ctx.user.id)


@router.delete("/{session_id}/registration", response_model=RegistrationStatus)
async def unregister(session_id: UUID, ctx: OrgMember, db: Db):
    return await registrations.unregister(db, ctx.org_id, session_id, ctx.user.id)


@router.get("/{session_id}/registrations", response_model=list[Registrant])
async def list_registrants(session_id: UUID, ctx: OrgLeader, db: Db):
    """Leaders: who is coming."""
    return await registrations.list_registrants(db, ctx.org_id, session_id)
