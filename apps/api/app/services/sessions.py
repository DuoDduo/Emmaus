"""A church's schedule, and who may enter a session.

Every query is filtered by org_id, so a session id from another church is simply
"not found" (no cross-church reads, even with a guessed id).
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.constants import SessionStatus
from app.core.errors import AppError, not_found
from app.schemas.session import Session, SessionCreate, SessionUpdate

# room_name is read for internal use only; the Session model leaves it out.
COLUMNS = (
    "id, org_id, group_id, host_id, title, description, kind, status, "
    "starts_at, ends_at, passage, waiting_room, room_name, capacity, recurrence_id"
)

# Sessions that started up to this long ago still show, so live ones are listed.
LOOK_BACK = timedelta(hours=6)


async def list_sessions(
    db: AsyncClient, org_id: UUID, start: datetime | None = None, end: datetime | None = None
) -> list[Session]:
    """Upcoming and live sessions, soonest first. Cancelled sessions are left out."""
    since = start or datetime.now(UTC) - LOOK_BACK
    query = (
        db.table("sessions")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .gte("starts_at", since.isoformat())
        .neq("status", "cancelled")
        .order("starts_at")
        .limit(100)
    )
    if end:
        query = query.lte("starts_at", end.isoformat())

    result = await query.execute()
    return [Session.model_validate(row) for row in result.data]


async def get_session_row(db: AsyncClient, org_id: UUID, session_id: UUID) -> dict[str, Any]:
    """The full row, including the private room name. For use inside the API only."""
    result = await (
        db.table("sessions")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Session")
    return result.data[0]


async def get_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> Session:
    return Session.model_validate(await get_session_row(db, org_id, session_id))


async def create_session(
    db: AsyncClient, org_id: UUID, data: SessionCreate, host_id: UUID
) -> Session:
    if data.group_id:
        # The group must belong to the same church.
        group = await (
            db.table("groups")
            .select("id")
            .eq("org_id", str(org_id))
            .eq("id", str(data.group_id))
            .limit(1)
            .execute()
        )
        if not group.data:
            raise not_found("Group")

    base = {
        "org_id": str(org_id),
        "host_id": str(host_id),
        **data.model_dump(mode="json", exclude={"repeat_weekly"}),
    }
    rows = [base]
    if data.repeat_weekly:
        base["recurrence_id"] = str(uuid.uuid4())
        for week in range(1, data.repeat_weekly + 1):
            shift = timedelta(weeks=week)
            copy = {**base, "starts_at": (data.starts_at + shift).isoformat()}
            if data.ends_at:
                copy["ends_at"] = (data.ends_at + shift).isoformat()
            rows.append(copy)
    result = await db.table("sessions").insert(rows).execute()
    return Session.model_validate(result.data[0])


async def update_session(
    db: AsyncClient, org_id: UUID, session_id: UUID, data: SessionUpdate
) -> tuple[Session, bool]:
    """Changes a scheduled session. Returns the session and whether its start moved."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer on the schedule")
    changes = data.model_dump(mode="json", exclude_none=True)
    starts = data.starts_at or datetime.fromisoformat(session["starts_at"])
    ends = data.ends_at or (
        datetime.fromisoformat(session["ends_at"]) if session.get("ends_at") else None
    )
    if ends and ends <= starts:
        raise AppError(422, "The end time must be after the start time")
    if not changes:
        return Session.model_validate(session), False
    moved = data.starts_at is not None and starts != datetime.fromisoformat(session["starts_at"])
    result = await (
        db.table("sessions")
        .update(changes)
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .execute()
    )
    return Session.model_validate({**session, **result.data[0]}), moved


async def cancel_following(
    db: AsyncClient, org_id: UUID, session_id: UUID
) -> list[dict[str, Any]]:
    """Cancels this session and every later, not yet started one in its series."""
    first = await get_session_row(db, org_id, session_id)
    if first["status"] != "scheduled":
        raise AppError(409, "Only a session that has not started can be cancelled")
    if not first.get("recurrence_id"):
        return [await cancel_session(db, org_id, session_id)]
    result = await (
        db.table("sessions")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("recurrence_id", first["recurrence_id"])
        .eq("status", "scheduled")
        .gte("starts_at", first["starts_at"])
        .execute()
    )
    for row in result.data:
        await (
            db.table("sessions")
            .update({"status": "cancelled"})
            .eq("org_id", str(org_id))
            .eq("id", str(row["id"]))
            .execute()
        )
    return result.data


async def cancel_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> dict[str, Any]:
    """Takes a session off the schedule. Live or finished sessions cannot be cancelled."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] != "scheduled":
        raise AppError(409, "Only a session that has not started can be cancelled")
    await (
        db.table("sessions")
        .update({"status": "cancelled"})
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .execute()
    )
    return session


async def end_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> None:
    """A leader ends a live session (also done by LiveKit's room_finished webhook)."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] != "live":
        raise AppError(409, "Only a live session can be ended")
    await (
        db.table("sessions")
        .update({"status": "ended"})
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .execute()
    )


async def join_session(
    db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID, is_leader: bool
) -> dict[str, Any]:
    """Checks the member may enter, records attendance, and returns the row.

    When a leader opens a scheduled session it becomes live straight away, so
    recording works even before LiveKit's webhook reports the room started.
    """
    session = await get_session_row(db, org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    if is_leader and session["status"] == "scheduled":
        await (
            db.table("sessions")
            .update({"status": "live"})
            .eq("org_id", str(org_id))
            .eq("id", str(session_id))
            .execute()
        )
        session["status"] = "live"

    attendance = {
        "org_id": str(org_id),
        "session_id": str(session_id),
        "profile_id": str(profile_id),
    }
    await (
        db.table("attendance")
        .upsert(attendance, on_conflict="session_id,profile_id", ignore_duplicates=True)
        .execute()
    )
    return session


async def set_status_by_room(db: AsyncClient, room_name: str, status: SessionStatus) -> None:
    """Called from the LiveKit webhook when a room opens or closes.

    Room names are random and unique across all churches, so no org filter is needed.
    """
    await db.table("sessions").update({"status": status}).eq("room_name", room_name).execute()
