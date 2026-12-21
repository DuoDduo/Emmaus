"""Inside a live session: the waiting room, chat, raised hands and leader controls.

Admission is enforced on the server: a member of a session with a waiting room
gets no LiveKit token until a leader admits them, and someone removed cannot
come back. Leaders' controls (mute, remove, end) act through LiveKit's server API.
"""

from contextlib import suppress
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.schemas.room import ChatMessage, RaisedHand, WaitingPerson

# Chat rate limit: at most CHAT_BURST messages per person in CHAT_WINDOW.
CHAT_BURST = 5
CHAT_WINDOW = timedelta(seconds=10)
AUDIO = 0  # livekit.protocol.models.TrackType.AUDIO


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _name(row: dict[str, Any]) -> str:
    return (row.get("profiles") or {}).get("display_name") or "Someone"


async def _admission(db: AsyncClient, session_id: str, profile_id: str) -> dict | None:
    result = await (
        db.table("room_admissions")
        .select("status")
        .eq("session_id", session_id)
        .eq("profile_id", profile_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def admit_or_wait(
    db: AsyncClient, org_id: UUID, session: dict[str, Any], profile_id: UUID, is_leader: bool
) -> str:
    """'admitted' or 'waiting'. Raises 403 for people a leader turned away or removed."""
    session_id, person = str(session["id"]), str(profile_id)
    existing = await _admission(db, session_id, person)
    if existing and existing["status"] in ("denied", "removed") and not is_leader:
        raise AppError(403, "A leader has not let you into this session")
    if is_leader or not session.get("waiting_room"):
        status = "admitted"
    elif existing:
        return existing["status"]
    else:
        status = "waiting"
    if not existing or existing["status"] != status:
        await (
            db.table("room_admissions")
            .upsert(
                {
                    "org_id": str(org_id),
                    "session_id": session_id,
                    "profile_id": person,
                    "status": status,
                    "requested_at": _now(),
                },
                on_conflict="session_id,profile_id",
            )
            .execute()
        )
    return status


async def require_admitted(
    db: AsyncClient, session: dict[str, Any], profile_id: UUID, is_leader: bool
) -> None:
    """Chat and hands are for people in the room: leaders, or admitted members."""
    if is_leader:
        return
    existing = await _admission(db, str(session["id"]), str(profile_id))
    if not existing or existing["status"] != "admitted":
        raise AppError(403, "Join the session first")


async def list_waiting(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[WaitingPerson]:
    result = await (
        db.table("room_admissions")
        .select("profile_id, requested_at, profiles!profile_id(display_name)")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("status", "waiting")
        .order("requested_at")
        .execute()
    )
    return [
        WaitingPerson(
            profile_id=row["profile_id"], display_name=_name(row), requested_at=row["requested_at"]
        )
        for row in result.data
    ]


async def decide(
    db: AsyncClient,
    org_id: UUID,
    session_id: UUID,
    profile_id: UUID | None,
    status: str,
    leader_id: UUID,
) -> int:
    """Admit or deny one waiting person, or everyone waiting when profile_id is None."""
    query = (
        db.table("room_admissions")
        .update({"status": status, "decided_at": _now(), "decided_by": str(leader_id)})
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("status", "waiting")
    )
    if profile_id:
        query = query.eq("profile_id", str(profile_id))
    result = await query.execute()
    if profile_id and not result.data:
        raise not_found("Waiting person")
    return len(result.data)


# --- Chat -----------------------------------------------------------------------


async def list_messages(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[ChatMessage]:
    """The latest 100 messages, oldest first."""
    result = await (
        db.table("room_messages")
        .select("id, profile_id, body, created_at, profiles!profile_id(display_name)")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .is_("deleted_at", "null")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    rows = list(reversed(result.data))
    return [ChatMessage.model_validate({**row, "display_name": _name(row)}) for row in rows]


async def post_message(
    db: AsyncClient,
    org_id: UUID,
    session: dict[str, Any],
    profile_id: UUID,
    display_name: str,
    body: str,
) -> ChatMessage:
    # Open while people are in the room, also before a leader arrives (members can enter
    # early when there is no waiting room); closed once the session is over.
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session has ended, so its chat is closed")
    since = (datetime.now(UTC) - CHAT_WINDOW).isoformat()
    recent = await (
        db.table("room_messages")
        .select("id", count="exact")
        .eq("session_id", str(session["id"]))
        .eq("profile_id", str(profile_id))
        .gte("created_at", since)
        .execute()
    )
    if (recent.count or 0) >= CHAT_BURST:
        raise AppError(429, "You are sending messages too quickly. Wait a few seconds.")
    row = {
        "org_id": str(org_id),
        "session_id": str(session["id"]),
        "profile_id": str(profile_id),
        "body": body,
        "created_at": _now(),
    }
    result = await db.table("room_messages").insert(row).execute()
    return ChatMessage.model_validate({**result.data[0], "display_name": display_name})


async def delete_message(
    db: AsyncClient, org_id: UUID, session_id: UUID, message_id: UUID, leader_id: UUID
) -> None:
    result = await (
        db.table("room_messages")
        .update({"deleted_at": _now(), "deleted_by": str(leader_id)})
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("id", str(message_id))
        .execute()
    )
    if not result.data:
        raise not_found("Message")


# --- Raised hands ------------------------------------------------------------------


async def set_hand(
    db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID, raised: bool
) -> None:
    row = {
        "org_id": str(org_id),
        "session_id": str(session_id),
        "profile_id": str(profile_id),
        "lowered_at": None if raised else _now(),
    }
    if raised:
        row["raised_at"] = _now()
    await db.table("hand_raises").upsert(row, on_conflict="session_id,profile_id").execute()


async def list_hands(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[RaisedHand]:
    """Raised hands in the order they went up: the queue leaders call on."""
    result = await (
        db.table("hand_raises")
        .select("profile_id, raised_at, profiles!profile_id(display_name)")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .is_("lowered_at", "null")
        .order("raised_at")
        .execute()
    )
    return [
        RaisedHand(
            profile_id=row["profile_id"], display_name=_name(row), raised_at=row["raised_at"]
        )
        for row in result.data
    ]


# --- Leader controls through LiveKit -------------------------------------------------


async def mute(livekit: Any, room_name: str, profile_id: UUID) -> int:
    """Mutes every microphone track the person is publishing. Returns how many."""
    identity = str(profile_id)
    try:
        participant = await livekit.room.get_participant(
            api.RoomParticipantIdentity(room=room_name, identity=identity)
        )
    except api.TwirpError as exc:
        raise AppError(404, "That person is not in the room") from exc
    muted = 0
    for track in participant.tracks:
        if track.type == AUDIO and not track.muted:
            await livekit.room.mute_published_track(
                api.MuteRoomTrackRequest(
                    room=room_name, identity=identity, track_sid=track.sid, muted=True
                )
            )
            muted += 1
    return muted


async def remove(
    db: AsyncClient, livekit: Any, org_id: UUID, session: dict[str, Any], profile_id: UUID
) -> None:
    """Takes the person out of the room and keeps them out of this session."""
    await (
        db.table("room_admissions")
        .upsert(
            {
                "org_id": str(org_id),
                "session_id": str(session["id"]),
                "profile_id": str(profile_id),
                "status": "removed",
                "decided_at": _now(),
            },
            on_conflict="session_id,profile_id",
        )
        .execute()
    )
    # Already gone is fine: the admission record still keeps them out.
    with suppress(api.TwirpError):
        await livekit.room.remove_participant(
            api.RoomParticipantIdentity(room=session["room_name"], identity=str(profile_id))
        )


async def end_room(db: AsyncClient, livekit: Any, org_id: UUID, session: dict[str, Any]) -> None:
    """Ends the session for everyone: LiveKit closes the room, the session is ended."""
    if session["status"] not in ("live", "scheduled"):
        raise AppError(409, "This session is not running")
    with suppress(api.TwirpError):  # the room may already be empty and closed
        await livekit.room.delete_room(api.DeleteRoomRequest(room=session["room_name"]))
    await (
        db.table("sessions")
        .update({"status": "ended"})
        .eq("org_id", str(org_id))
        .eq("id", str(session["id"]))
        .execute()
    )
