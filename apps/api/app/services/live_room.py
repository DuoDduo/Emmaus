"""Inside a live session: the waiting room, chat, raised hands and leader controls.

Admission is enforced on the server. Active members of the church go straight in once a
leader has started the session; before that they are told it has not started, and nobody has
to approve them. When a session is set so that members wait too (`members_wait`), a member
gets no LiveKit token until a leader admits them. Someone removed or turned away can
ask again: they go back to the waiting room (even when the session has none) and a
leader decides. Guests (people without an account, see services/guests.py) appear in
the same waiting room, hands and chat, with the room identity "guest_<id>". Leaders'
controls (mute, remove, end) act through LiveKit's server API.

A LiveKit token still works for a while after a leader takes its holder out or ends the
session. So each arrival LiveKit reports is checked again (`turn_away_if_not_allowed`).
"""

import logging
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.core.identity import guest_identity, parse_identity
from app.schemas.room import ChatMessage, RaisedHand, ScriptureState, WaitingPerson
from app.services import attendance

logger = logging.getLogger("emmaus.room")

# Chat rate limit: at most CHAT_BURST messages per person in CHAT_WINDOW.
CHAT_BURST = 5
CHAT_WINDOW = timedelta(seconds=10)


async def scripture_state(
    db: AsyncClient, org_id: UUID | str, session_id: UUID | str
) -> ScriptureState:
    result = await (
        db.table("sessions")
        .select("scripture_reference, scripture_translation")
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Session")
    row = result.data[0]
    return ScriptureState(
        reference=row.get("scripture_reference"), translation=row.get("scripture_translation")
    )


async def set_scripture_state(
    db: AsyncClient, org_id: UUID, session_id: UUID, state: ScriptureState
) -> None:
    result = await (
        db.table("sessions")
        .update(
            {
                "scripture_reference": state.reference,
                "scripture_translation": state.translation if state.reference else None,
            }
        )
        .eq("org_id", str(org_id))
        .eq("id", str(session_id))
        .execute()
    )
    if not result.data:
        raise not_found("Session")


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _name(row: dict[str, Any]) -> str:
    return (row.get("profiles") or {}).get("display_name") or "Someone"


def guest_label(name: str) -> str:
    """How a guest's name shows to everyone in the room."""
    return f"{name} (guest)"


async def _admission(db: AsyncClient, session_id: str, profile_id: str) -> dict | None:
    result = await (
        db.table("room_admissions")
        .select("status, decided_at")
        .eq("session_id", session_id)
        .eq("profile_id", profile_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def admit_or_wait(
    db: AsyncClient, org_id: UUID, session: dict[str, Any], profile_id: UUID, is_leader: bool
) -> str:
    """'admitted', 'waiting' (a leader must decide) or 'not_started'. Only for a member the
    route has already checked is active in this church.

    'not_started' matters: the first person in the room makes the session live and tells the
    whole church, so a member who is early must not be the one to do it. It is not saved, so
    they never show in the leader's queue, and asking again once it is live lets them in.

    Someone a leader removed or turned away is not shut out for good: joining again
    puts them back in the waiting room, and a leader lets them in or not. That holds
    even in a session without a waiting room, until a leader decides.
    """
    session_id, person = str(session["id"]), str(profile_id)
    existing = await _admission(db, session_id, person)
    current = existing["status"] if existing else None
    if is_leader:
        status = "admitted"
    elif current in ("denied", "removed"):
        status = "waiting"  # asking again
    elif current == "waiting" and existing and existing.get("decided_at"):
        return "waiting"  # asked again after a leader's decision: a leader decides
    elif not session.get("waiting_room"):
        status = "admitted"
    elif current == "admitted":
        return "admitted"
    elif session.get("members_wait"):
        status = "waiting"
    elif session["status"] == "live":
        status = "admitted"
    else:
        return "not_started"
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
    people = [
        WaitingPerson(
            profile_id=row["profile_id"], display_name=_name(row), requested_at=row["requested_at"]
        )
        for row in result.data
    ]
    guests = await (
        db.table("session_guests")
        .select("id, display_name, requested_at")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("status", "waiting")
        .execute()
    )
    people += [
        WaitingPerson(
            profile_id=guest_identity(row["id"]),
            display_name=guest_label(row["display_name"]),
            requested_at=row["requested_at"],
            is_guest=True,
        )
        for row in guests.data
    ]
    return sorted(people, key=lambda person: person.requested_at)


async def decide(
    db: AsyncClient,
    org_id: UUID,
    session_id: UUID,
    identity: str | None,
    status: str,
    leader_id: UUID,
) -> int:
    """Admit or deny one waiting person (member or guest), or everyone waiting when
    identity is None."""
    values = {"status": status, "decided_at": _now(), "decided_by": str(leader_id)}
    tables: list[tuple[str, str, str | None]] = []
    if identity is None:
        tables = [("room_admissions", "profile_id", None), ("session_guests", "id", None)]
    else:
        kind, person = parse_identity(identity)
        table, column = (
            ("session_guests", "id")
            if kind == "guest"
            else (
                "room_admissions",
                "profile_id",
            )
        )
        tables = [(table, column, str(person))]
    count = 0
    for table, column, person_id in tables:
        query = (
            db.table(table)
            .update(values)
            .eq("org_id", str(org_id))
            .eq("session_id", str(session_id))
            .eq("status", "waiting")
        )
        if person_id:
            query = query.eq(column, person_id)
        result = await query.execute()
        count += len(result.data)
    if identity is not None and not count:
        raise not_found("Waiting person")
    return count


# --- Chat -----------------------------------------------------------------------


def _chat_message(row: dict[str, Any]) -> ChatMessage:
    if row.get("guest_id"):
        sender, name = guest_identity(row["guest_id"]), guest_label(row.get("guest_name") or "")
    else:
        sender, name = row.get("profile_id"), _name(row)
    return ChatMessage.model_validate({**row, "profile_id": sender, "display_name": name})


async def list_messages(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[ChatMessage]:
    """The latest 100 messages, oldest first, from members and guests."""
    result = await (
        db.table("room_messages")
        .select(
            "id, profile_id, guest_id, guest_name, body, created_at, "
            "profiles!profile_id(display_name)"
        )
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .is_("deleted_at", "null")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    return [_chat_message(row) for row in reversed(result.data)]


async def post_message(
    db: AsyncClient,
    org_id: UUID,
    session: dict[str, Any],
    profile_id: UUID | None,
    display_name: str,
    body: str,
    guest_id: UUID | None = None,
) -> ChatMessage:
    """Saves one chat line from a member, or from a guest when guest_id is given."""
    # Open while people are in the room, also before a leader arrives (members can enter
    # early when there is no waiting room); closed once the session is over.
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session has ended, so its chat is closed")
    since = (datetime.now(UTC) - CHAT_WINDOW).isoformat()
    sender = ("guest_id", str(guest_id)) if guest_id else ("profile_id", str(profile_id))
    recent = await (
        db.table("room_messages")
        .select("id", count="exact")
        .eq("session_id", str(session["id"]))
        .eq(*sender)
        .gte("created_at", since)
        .execute()
    )
    if (recent.count or 0) >= CHAT_BURST:
        raise AppError(429, "You are sending messages too quickly. Wait a few seconds.")
    row: dict[str, Any] = {
        "org_id": str(org_id),
        "session_id": str(session["id"]),
        "profile_id": str(profile_id) if profile_id else None,
        "body": body,
        "created_at": _now(),
    }
    if guest_id:
        row |= {"guest_id": str(guest_id), "guest_name": display_name}
    result = await db.table("room_messages").insert(row).execute()
    return _chat_message({**result.data[0], "profiles": {"display_name": display_name}})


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
    hands = [
        RaisedHand(
            profile_id=row["profile_id"], display_name=_name(row), raised_at=row["raised_at"]
        )
        for row in result.data
    ]
    guests = await (
        db.table("session_guests")
        .select("id, display_name, hand_raised_at")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("status", "admitted")
        .execute()
    )
    hands += [
        RaisedHand(
            profile_id=guest_identity(row["id"]),
            display_name=guest_label(row["display_name"]),
            raised_at=row["hand_raised_at"],
            is_guest=True,
        )
        for row in guests.data
        if row.get("hand_raised_at")
    ]
    return sorted(hands, key=lambda hand: hand.raised_at)


async def lower_hand(db: AsyncClient, org_id: UUID, session_id: UUID, identity: str) -> None:
    """A leader lowers someone's hand (member or guest)."""
    kind, person = parse_identity(identity)
    if kind == "member":
        await set_hand(db, org_id, session_id, person, False)
        return
    await (
        db.table("session_guests")
        .update({"hand_raised_at": None})
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("id", str(person))
        .execute()
    )


# --- Leader controls through LiveKit -------------------------------------------------


async def _take_out(livekit: Any, room_name: str, identity: str) -> None:
    with suppress(api.TwirpError):  # already gone is fine
        await livekit.room.remove_participant(
            api.RoomParticipantIdentity(room=room_name, identity=identity)
        )


async def remove(
    db: AsyncClient,
    livekit: Any,
    org_id: UUID,
    session: dict[str, Any],
    identity: str,
    leader_id: UUID | None = None,
) -> None:
    """Takes the person (member or guest) out of the room. They are not shut out: if
    they join again they wait until a leader lets them back in."""
    kind, person = parse_identity(identity)
    # Disconnect first. Only a missing participant counts as already removed.
    try:
        await livekit.room.remove_participant(
            api.RoomParticipantIdentity(room=session["room_name"], identity=identity)
        )
    except api.TwirpError as exc:
        if exc.code != "not_found":
            raise AppError(503, "Could not disconnect the participant. Try again.") from exc
    decided = {"status": "removed", "decided_at": _now()}
    if leader_id:
        decided["decided_by"] = str(leader_id)
    if kind == "guest":
        await (
            db.table("session_guests")
            .update({**decided, "hand_raised_at": None})
            .eq("org_id", str(org_id))
            .eq("session_id", str(session["id"]))
            .eq("id", str(person))
            .execute()
        )
    else:
        await (
            db.table("room_admissions")
            .upsert(
                {
                    "org_id": str(org_id),
                    "session_id": str(session["id"]),
                    "profile_id": str(person),
                    **decided,
                },
                on_conflict="session_id,profile_id",
            )
            .execute()
        )
        await set_hand(db, org_id, session["id"], person, False)
    # Once more, for a phone that came straight back before the record above was saved.
    await _take_out(livekit, session["room_name"], identity)


async def _may_be_in(db: AsyncClient, session: dict[str, Any], identity: str) -> bool:
    kind, person = parse_identity(identity)
    if session["status"] in ("ended", "cancelled"):
        return False
    session_id = str(session["id"])
    if kind == "guest":
        guest = await (
            db.table("session_guests")
            .select("status")
            .eq("session_id", session_id)
            .eq("id", str(person))
            .limit(1)
            .execute()
        )
        return bool(guest.data) and guest.data[0]["status"] == "admitted"
    member = await (
        db.table("organization_members")
        .select("status")
        .eq("org_id", str(session["org_id"]))
        .eq("profile_id", str(person))
        .limit(1)
        .execute()
    )
    if not member.data or member.data[0]["status"] != "active":
        return False
    admission = await _admission(db, session_id, str(person))
    return admission is None or admission["status"] == "admitted"


async def turn_away_if_not_allowed(
    db: AsyncClient, livekit: Any, room_name: str, identity: str
) -> bool:
    """LiveKit says someone came in. Takes them out again if they should not be there:
    removed or turned away, no longer in the church, or the session is over. Returns
    whether they were turned away. Anyone who is not a person of ours (LiveKit's own
    recorder) is left alone."""
    found = await (
        db.table("sessions")
        .select("id, org_id, status")
        .eq("room_name", room_name)
        .limit(1)
        .execute()
    )
    if not found.data:
        return False
    try:
        if await _may_be_in(db, found.data[0], identity):
            return False
    except AppError:
        return False  # not a member's or a guest's identity
    await _take_out(livekit, room_name, identity)
    logger.info("Turned someone away from session %s", found.data[0]["id"])
    return True


async def leave_live_rooms(
    db: AsyncClient, livekit: Any, org_id: UUID, profile_id: UUID | str
) -> None:
    """Someone is no longer in the church: they leave any of its rooms they are in now."""
    live = await (
        db.table("sessions")
        .select("room_name")
        .eq("org_id", str(org_id))
        .eq("status", "live")
        .execute()
    )
    for session in live.data:
        try:
            await _take_out(livekit, session["room_name"], str(profile_id))
        except Exception:  # they are out of the church either way
            logger.exception("Could not take someone out of a live room")


async def end_room(db: AsyncClient, livekit: Any, org_id: UUID, session: dict[str, Any]) -> None:
    """Ends the session for everyone: LiveKit closes the room, the session is ended."""
    if session["status"] not in ("live", "scheduled"):
        raise AppError(409, "This session is not running")
    try:
        await livekit.room.delete_room(api.DeleteRoomRequest(room=session["room_name"]))
    except api.TwirpError as exc:
        if exc.code != "not_found":
            raise AppError(503, "Could not close the room. Try again.") from exc
    await (
        db.table("sessions")
        .update({"status": "ended"})
        .eq("org_id", str(org_id))
        .eq("id", str(session["id"]))
        .execute()
    )
    await attendance.close_open(db, session["id"])
