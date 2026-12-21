"""Who came to a session, and church attendance reports.

Rows come from three places, all into `attendance` (one row per person per session):
  - joining in the app (sessions.join_session) and LiveKit `participant_joined`
  - LiveKit `participant_left`, which records when they left and for how long
  - a leader marking someone present by hand (source 'manual', audited by the route)

Duration is first join to last leave; time away in between is not subtracted.
Reports only count rows; nothing is estimated.
"""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.schemas.church_structure import (
    AttendanceRecord,
    AttendanceReport,
    SessionAttendance,
)
from app.services.structure import require_active_member


def _parse(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


async def _session_by_room(db: AsyncClient, room_name: str) -> dict[str, Any] | None:
    result = await (
        db.table("sessions").select("id, org_id").eq("room_name", room_name).limit(1).execute()
    )
    return result.data[0] if result.data else None


async def _row(db: AsyncClient, session_id: str, profile_id: str) -> dict[str, Any] | None:
    result = await (
        db.table("attendance")
        .select("*")
        .eq("session_id", session_id)
        .eq("profile_id", profile_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


def _profile_id(identity: str) -> str | None:
    """LiveKit identities are profile ids; anything else (an egress, a bot) is ignored."""
    try:
        return str(UUID(identity))
    except ValueError:
        return None


async def record_join(db: AsyncClient, room_name: str, identity: str, at: datetime) -> bool:
    """LiveKit `participant_joined`. Returns False when the event is not one of ours."""
    session = await _session_by_room(db, room_name)
    profile_id = _profile_id(identity)
    if not session or not profile_id:
        return False
    existing = await _row(db, session["id"], profile_id)
    if existing:
        # Back again: they are present until the next leave.
        await (
            db.table("attendance")
            .update({"left_at": None})
            .eq("session_id", session["id"])
            .eq("profile_id", profile_id)
            .execute()
        )
        return True
    await (
        db.table("attendance")
        .upsert(
            {
                "session_id": session["id"],
                "profile_id": profile_id,
                "org_id": session["org_id"],
                "joined_at": at.isoformat(),
                "source": "live",
            },
            on_conflict="session_id,profile_id",
            ignore_duplicates=True,
        )
        .execute()
    )
    return True


async def record_leave(db: AsyncClient, room_name: str, identity: str, at: datetime) -> bool:
    """LiveKit `participant_left`: when they left and how long since they first joined."""
    session = await _session_by_room(db, room_name)
    profile_id = _profile_id(identity)
    if not session or not profile_id:
        return False
    existing = await _row(db, session["id"], profile_id)
    if not existing:
        return False
    seconds = max(0, int((at - _parse(existing["joined_at"])).total_seconds()))
    await (
        db.table("attendance")
        .update({"left_at": at.isoformat(), "duration_seconds": seconds})
        .eq("session_id", session["id"])
        .eq("profile_id", profile_id)
        .execute()
    )
    return True


async def list_for_session(
    db: AsyncClient, org_id: UUID, session_id: UUID
) -> list[AttendanceRecord]:
    result = await (
        db.table("attendance")
        .select("*, profiles!profile_id(display_name)")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .execute()
    )
    records = [
        AttendanceRecord(
            profile_id=row["profile_id"],
            display_name=(row.get("profiles") or {}).get("display_name") or "Member",
            source=row.get("source") or "live",
            joined_at=row["joined_at"],
            left_at=row.get("left_at"),
            duration_seconds=row.get("duration_seconds") or 0,
            note=row.get("note"),
        )
        for row in result.data
    ]
    return sorted(records, key=lambda record: record.display_name.lower())


async def mark_present(
    db: AsyncClient,
    org_id: UUID,
    session: dict[str, Any],
    profile_id: UUID,
    leader_id: UUID,
    note: str | None,
) -> None:
    """A leader records someone as present, e.g. at an in-person service."""
    if session["status"] == "cancelled":
        raise AppError(409, "This session was cancelled")
    await require_active_member(db, org_id, profile_id)
    if await _row(db, session["id"], str(profile_id)):
        raise AppError(409, "Already marked present")
    await (
        db.table("attendance")
        .insert(
            {
                "session_id": session["id"],
                "profile_id": str(profile_id),
                "org_id": str(org_id),
                "joined_at": session["starts_at"],
                "source": "manual",
                "marked_by": str(leader_id),
                "note": note,
            }
        )
        .execute()
    )


async def unmark(db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID) -> None:
    result = await (
        db.table("attendance")
        .delete()
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Attendance record")


async def report(
    db: AsyncClient, org_id: UUID, since: datetime, until: datetime
) -> AttendanceReport:
    """Per-session counts for sessions starting in [since, until), plus totals."""
    if until <= since:
        raise AppError(422, "The end of the range must be after the start")
    sessions = await (
        db.table("sessions")
        .select("id, title, starts_at, status")
        .eq("org_id", str(org_id))
        .gte("starts_at", since.astimezone(UTC).isoformat())
        .lt("starts_at", until.astimezone(UTC).isoformat())
        .neq("status", "cancelled")
        .order("starts_at")
        .execute()
    )
    ids = [row["id"] for row in sessions.data]
    rows: list[dict[str, Any]] = []
    if ids:
        result = await (
            db.table("attendance")
            .select("session_id, profile_id")
            .eq("org_id", str(org_id))
            .in_("session_id", ids)
            .execute()
        )
        rows = result.data
    per_session: dict[str, int] = {}
    for row in rows:
        per_session[row["session_id"]] = per_session.get(row["session_id"], 0) + 1
    members = await (
        db.table("organization_members")
        .select("profile_id", count="exact")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .execute()
    )
    return AttendanceReport(
        sessions=[
            SessionAttendance(
                session_id=row["id"],
                title=row["title"],
                starts_at=row["starts_at"],
                status=row["status"],
                attendees=per_session.get(row["id"], 0),
            )
            for row in sessions.data
        ],
        total_attendances=len(rows),
        unique_attendees=len({row["profile_id"] for row in rows}),
        active_members=members.count or 0,
    )
