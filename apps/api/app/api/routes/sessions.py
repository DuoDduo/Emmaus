from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from pydantic import AwareDatetime

from app.api.deps import AppSettings, Db, OrgLeader, OrgMember, Push, get_current_user
from app.core.errors import AppError
from app.schemas.registration import Registrant, RegistrationStatus
from app.schemas.room import JoinResult
from app.schemas.session import Session, SessionCreate, SessionUpdate
from app.schemas.session_link import SessionShareLink
from app.services import (
    audit,
    live_notices,
    live_room,
    mics,
    registrations,
    reminders,
    session_links,
)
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
    push: Push,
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
        await reminders.cancel_for_session(db, ctx.org, session, settings.web_origin, push)


@router.post("/{session_id}/end", status_code=204)
async def end_session(session_id: UUID, ctx: OrgLeader, db: Db) -> None:
    """End a live session (leaders)."""
    await service.end_session(db, ctx.org_id, session_id)


@router.post("/{session_id}/complete", status_code=204)
async def complete_session(session_id: UUID, ctx: OrgLeader, db: Db) -> None:
    """Mark a session as done (leaders), before it starts or while it is live.
    It leaves the schedule, and reminders that have not gone out are dropped."""
    session = await service.complete_session(db, ctx.org_id, session_id)
    if session["status"] == "scheduled":
        await reminders.drop_for_session(db, ctx.org_id, session_id)
    await audit.record(
        db,
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        action="session.completed",
        target_type="session",
        target_id=session_id,
    )


@router.delete("/{session_id}", status_code=204)
async def delete_session(
    session_id: UUID, ctx: OrgLeader, db: Db, settings: AppSettings, push: Push
) -> None:
    """Delete a session for good (leaders). People with a reminder for an upcoming
    session are told it is off. Live sessions, and ones with recordings, are refused."""
    session = await service.deletable_session(db, ctx.org_id, session_id)
    if session["status"] == "scheduled":
        # Tell people first: their reminders go with the session.
        await reminders.cancel_for_session(db, ctx.org, session, settings.web_origin, push)
    await service.delete_session(db, ctx.org_id, session_id)
    await audit.record(
        db,
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        action="session.deleted",
        target_type="session",
        target_id=session_id,
        metadata={"title": session["title"]},
    )


@router.get("/{session_id}/share-link", response_model=SessionShareLink)
async def get_share_link(session_id: UUID, ctx: OrgLeader, db: Db, settings: AppSettings):
    """The session's share link (leaders). Whoever accepts it says they are coming, and
    joins the church as a member if they are not one yet."""
    return await session_links.share_link(db, settings, ctx.org_id, session_id)


@router.post("/{session_id}/join", response_model=JoinResult)
async def join_session(
    session_id: UUID,
    ctx: OrgMember,
    db: Db,
    settings: AppSettings,
    background: BackgroundTasks,
    push: Push,
):
    """A LiveKit token for this member, or `waiting` with the reason: the session has not
    started, or a leader must let them in.

    Admission is enforced here: no token is issued before it. The leader
    who turns it live sets off the "live now" notice to the church (after the reply).
    """
    is_leader = ctx.at_least("leader")
    session = await service.get_session_row(db, ctx.org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    answer = await live_room.admit_or_wait(db, ctx.org_id, session, ctx.user.id, is_leader)
    if answer != "admitted":
        reason = "not_started" if answer == "not_started" else "approval"
        return JoinResult(status="waiting", reason=reason)
    session, started = await service.join_session(
        db, ctx.org_id, session_id, ctx.user.id, is_leader, ctx.user.display_name
    )
    if started:
        background.add_task(
            live_notices.notify_live, db, session, ctx.user.id, settings.web_origin, push
        )
    host = mics.is_host(ctx.role, session["kind"], session["host_id"], ctx.user.id)
    policy = session.get("mic_policy") or "open"
    token = create_room_token(
        settings,
        ctx.user,
        ctx.role,
        session["room_name"],
        session["kind"],
        await mics.effective_sources(db, session, str(ctx.user.id), host),
    )
    return JoinResult(
        status="admitted",
        token=token.token,
        url=token.url,
        start_muted=mics.starts_muted(policy, host),
    )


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
