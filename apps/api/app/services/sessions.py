"""A church's schedule, and who may enter a session.

Every query is filtered by org_id, so a session id from another church is simply
"not found" (no cross-church reads, even with a guessed id).
"""

import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.core.constants import SessionStatus
from app.core.errors import AppError, not_found
from app.schemas.session import Session, SessionCreate, SessionUpdate
from app.services import attendance

# room_name and share_token are read for internal use only; the Session model leaves
# them out (the share link is given to leaders by its own route).
COLUMNS = (
    "id, org_id, group_id, host_id, title, description, kind, status, "
    "starts_at, ends_at, passage, waiting_room, members_wait, room_name, capacity, "
    "recurrence_id, share_token, mic_policy, allow_guests, started_by, started_by_name, started_at"
)

# Sessions that started up to this long ago still show, so live ones are listed.
LOOK_BACK = timedelta(hours=6)
# A session with no end time is taken to run this long.
DEFAULT_LENGTH = timedelta(hours=2)
# A live session that nobody is in is ended this long after its planned end.
STALE_AFTER = timedelta(minutes=30)


async def list_sessions(
    db: AsyncClient, org_id: UUID, start: datetime | None = None, end: datetime | None = None
) -> list[Session]:
    """Upcoming and live sessions, soonest first. Cancelled and finished ones are left out,
    so a session a leader marks complete leaves the schedule."""
    since = start or datetime.now(UTC) - LOOK_BACK
    query = (
        db.table("sessions")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .gte("starts_at", since.isoformat())
        .in_("status", ["scheduled", "live"])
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
    if data.repeat_weekly:
        base["recurrence_id"] = str(uuid.uuid4())
    rows = [{**base, "share_token": secrets.token_urlsafe(16)}]
    for week in range(1, data.repeat_weekly + 1):
        shift = timedelta(weeks=week)
        copy = {
            **base,
            "starts_at": (data.starts_at + shift).isoformat(),
            # Each week has its own share link.
            "share_token": secrets.token_urlsafe(16),
        }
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
    await attendance.close_open(db, session_id)


async def complete_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> dict[str, Any]:
    """A leader marks a session done. Works before it starts (it happened elsewhere, or
    was held without the room) and while it is live. Returns the row as it was."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] not in ("scheduled", "live"):
        raise AppError(409, "This session is already finished or cancelled")
    await (
        db.table("sessions")
        .update({"status": "ended"})
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .execute()
    )
    await attendance.close_open(db, session_id)
    return session


async def deletable_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> dict[str, Any]:
    """The row, if the session may be deleted. A live session must be ended first, and
    one with recordings keeps them safe: the recordings go from the library first."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] == "live":
        raise AppError(409, "This session is live. End it first, then delete it.")
    recordings = await (
        db.table("recordings")
        .select("id")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .limit(1)
        .execute()
    )
    if recordings.data:
        raise AppError(409, "This session has recordings. Delete them from the library first.")
    return session


async def delete_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> None:
    """Removes a session for good, with its registrations, reminders and quizzes.
    Call `deletable_session` first."""
    await (
        db.table("sessions").delete().eq("org_id", str(org_id)).eq("id", str(session_id)).execute()
    )


async def join_session(
    db: AsyncClient,
    org_id: UUID,
    session_id: UUID,
    profile_id: UUID,
    is_leader: bool,
    display_name: str | None = None,
) -> tuple[dict[str, Any], bool]:
    """Checks the member may enter, records attendance, and returns the row and whether
    this join is the one that started it.

    When a leader opens a scheduled session it becomes live straight away, so
    recording works even before LiveKit's webhook reports the room started. Every
    session has one room, so a second leader opening it joins the same room; only the
    first one is recorded as starting it (the update only matches a scheduled row).
    """
    session = await get_session_row(db, org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    started = False
    if is_leader and session["status"] == "scheduled":
        values = {
            "status": "live",
            "started_by": str(profile_id),
            "started_by_name": display_name,
            "started_at": datetime.now(UTC).isoformat(),
        }
        result = await (
            db.table("sessions")
            .update(values)
            .eq("org_id", str(org_id))
            .eq("id", str(session_id))
            .eq("status", "scheduled")
            .execute()
        )
        if result.data:
            started = True
            session.update(values)
        else:
            session = await get_session_row(db, org_id, session_id)

    await attendance.member_arrived(db, session, profile_id, datetime.now(UTC))
    return session, started


def planned_end(session: dict[str, Any]) -> datetime:
    """When the session was meant to finish (its start plus two hours if no end is set)."""
    if session.get("ends_at"):
        return datetime.fromisoformat(str(session["ends_at"]))
    return datetime.fromisoformat(str(session["starts_at"])) + DEFAULT_LENGTH


async def room_closed(db: AsyncClient, room_name: str) -> None:
    """LiveKit closed a room because everyone left (it does this about 20 seconds after
    the last person goes, also when a phone drops or a leader reloads the page).

    Anyone still marked in the room has left. The session itself only ends if its
    planned end has passed; before that it stays live, so people can come back in
    (LiveKit opens the room again when someone joins). A leader's End button, and the
    background job for live sessions left empty past their end, finish the rest.
    """
    found = await (
        db.table("sessions").select(COLUMNS).eq("room_name", room_name).limit(1).execute()
    )
    for row in found.data:
        await attendance.close_open(db, row["id"])
        if row["status"] == "live" and datetime.now(UTC) >= planned_end(row):
            await (
                db.table("sessions")
                .update({"status": "ended"})
                .eq("id", str(row["id"]))
                .eq("status", "live")
                .execute()
            )


async def end_stale(db: AsyncClient, livekit: Any) -> dict[str, int]:
    """Ends live sessions that are past their planned end and have nobody in the room.
    Run by the background job, for sessions nobody pressed End on."""
    rows = await db.table("sessions").select(COLUMNS).eq("status", "live").execute()
    now = datetime.now(UTC)
    ended = 0
    for row in rows.data:
        if now < planned_end(row) + STALE_AFTER:
            continue
        try:
            people = await livekit.room.list_participants(
                api.ListParticipantsRequest(room=row["room_name"])
            )
            if people.participants:
                continue  # still going: leave it live
        except api.TwirpError as exc:
            if exc.code != api.TwirpErrorCode.NOT_FOUND:
                continue  # LiveKit could not say who is there: look again at the next run
        await (
            db.table("sessions")
            .update({"status": "ended"})
            .eq("id", str(row["id"]))
            .eq("status", "live")
            .execute()
        )
        await attendance.close_open(db, row["id"])
        ended += 1
    return {"ended": ended}


async def set_status_by_room(
    db: AsyncClient, room_name: str, status: SessionStatus
) -> dict[str, Any] | None:
    """Called from the LiveKit webhook when a room opens or closes.

    Room names are random and unique across all churches, so no org filter is needed.
    Going live only changes a scheduled session (a leader usually started it already);
    the row is returned when this call is the one that made it live.
    """
    query = db.table("sessions")
    if status != "live":
        result = await query.update({"status": status}).eq("room_name", room_name).execute()
        if status == "ended":
            for row in result.data:
                await attendance.close_open(db, row["id"])
        return None
    values = {"status": "live", "started_at": datetime.now(UTC).isoformat()}
    result = await (
        query.update(values).eq("room_name", room_name).eq("status", "scheduled").execute()
    )
    return result.data[0] if result.data else None
