"""The schedule, and who may enter a session."""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.constants import SessionStatus
from app.core.errors import AppError, not_found
from app.schemas.session import Session, SessionCreate

# room_name is read for internal use only; the Session model leaves it out.
COLUMNS = ", ".join(
    [
        "id, group_id, host_id, title, kind, status",
        "starts_at, ends_at, passage, waiting_room, room_name",
    ]
)

# Sessions that started up to this long ago still show, so live ones are listed.
LOOK_BACK = timedelta(hours=6)


async def list_sessions(
    db: AsyncClient, start: datetime | None = None, end: datetime | None = None
) -> list[Session]:
    """Upcoming and live sessions, soonest first. Cancelled sessions are left out."""
    since = start or datetime.now(UTC) - LOOK_BACK
    query = (
        db.table("sessions")
        .select(COLUMNS)
        .gte("starts_at", since.isoformat())
        .neq("status", "cancelled")
        .order("starts_at")
        .limit(100)
    )
    if end:
        query = query.lte("starts_at", end.isoformat())

    result = await query.execute()
    return [Session.model_validate(row) for row in result.data]


async def get_session_row(db: AsyncClient, session_id: UUID) -> dict[str, Any]:
    """The full row, including the private room name. For use inside the API only."""
    result = await db.table("sessions").select(COLUMNS).eq("id", str(session_id)).limit(1).execute()
    if not result.data:
        raise not_found("Session")
    return result.data[0]


async def get_session(db: AsyncClient, session_id: UUID) -> Session:
    return Session.model_validate(await get_session_row(db, session_id))


async def create_session(db: AsyncClient, data: SessionCreate, host_id: UUID) -> Session:
    row = {"host_id": str(host_id), **data.model_dump(mode="json")}
    result = await db.table("sessions").insert(row).execute()
    return Session.model_validate(result.data[0])


async def cancel_session(db: AsyncClient, session_id: UUID) -> None:
    """Takes a session off the schedule. Live or finished sessions cannot be cancelled."""
    session = await get_session_row(db, session_id)
    if session["status"] != "scheduled":
        raise AppError(409, "Only a session that has not started can be cancelled")
    await db.table("sessions").update({"status": "cancelled"}).eq("id", str(session_id)).execute()


async def join_session(
    db: AsyncClient, session_id: UUID, profile_id: UUID, is_leader: bool
) -> dict[str, Any]:
    """Checks the member may enter, records attendance, and returns the row.

    When a leader opens a scheduled session it becomes live straight away, so
    recording works even before LiveKit's webhook reports the room started.
    """
    session = await get_session_row(db, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    if is_leader and session["status"] == "scheduled":
        await db.table("sessions").update({"status": "live"}).eq("id", str(session_id)).execute()
        session["status"] = "live"

    attendance = {"session_id": str(session_id), "profile_id": str(profile_id)}
    await (
        db.table("attendance")
        .upsert(attendance, on_conflict="session_id,profile_id", ignore_duplicates=True)
        .execute()
    )
    return session


async def set_status_by_room(db: AsyncClient, room_name: str, status: SessionStatus) -> None:
    """Called from the LiveKit webhook when a room opens or closes."""
    await db.table("sessions").update({"status": status}).eq("room_name", room_name).execute()
