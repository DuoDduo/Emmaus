"""Registration for sessions: members say they are coming, within the session's places."""

from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError
from app.schemas.registration import Registrant, RegistrationStatus
from app.services.sessions import get_session_row


async def _rows(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[dict[str, Any]]:
    result = await (
        db.table("session_registrations")
        .select("profile_id, created_at, profiles!profile_id(display_name)")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .order("created_at")
        .execute()
    )
    return result.data


def _status(session: dict[str, Any], rows: list[dict[str, Any]], me: UUID) -> RegistrationStatus:
    capacity = session.get("capacity")
    return RegistrationStatus(
        capacity=capacity,
        registered_count=len(rows),
        registered=any(str(row["profile_id"]) == str(me) for row in rows),
        full=capacity is not None and len(rows) >= capacity,
    )


async def status(
    db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID
) -> RegistrationStatus:
    session = await get_session_row(db, org_id, session_id)
    return _status(session, await _rows(db, org_id, session_id), profile_id)


async def register(
    db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID
) -> RegistrationStatus:
    """Takes a place. Saying yes twice is harmless; a full session answers 409."""
    session = await get_session_row(db, org_id, session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer on the schedule")
    rows = await _rows(db, org_id, session_id)
    current = _status(session, rows, profile_id)
    if current.registered:
        return current
    if current.full:
        raise AppError(409, "This session is full")
    row = {"session_id": str(session_id), "org_id": str(org_id), "profile_id": str(profile_id)}
    await db.table("session_registrations").insert(row).execute()
    return _status(session, [*rows, row], profile_id)


async def unregister(
    db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID
) -> RegistrationStatus:
    session = await get_session_row(db, org_id, session_id)
    await (
        db.table("session_registrations")
        .delete()
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    return _status(session, await _rows(db, org_id, session_id), profile_id)


async def list_registrants(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[Registrant]:
    """Leaders: who is coming, in the order they registered."""
    await get_session_row(db, org_id, session_id)
    return [
        Registrant(
            profile_id=row["profile_id"],
            display_name=(row.get("profiles") or {}).get("display_name") or "Member",
            registered_at=row["created_at"],
        )
        for row in await _rows(db, org_id, session_id)
    ]
