"""Guests: people who join one session from its share link with only a name and an
email, without an Emmaus account (for example visitors who are not church members).

- The leader turns it on per session (`sessions.allow_guests`).
- A guest is never a church member. To become one, they create an account.
- Guests go through the same waiting room as members: with a waiting room a leader lets
  them in; without one they go straight in. A guest a leader removed or turned away can
  ask again and waits for a leader's decision.
- An email address is not proof of who someone is. Behind a waiting room, asking again
  with an email that was let in means waiting again, unless the browser also sends the
  key it was given: otherwise anyone who knew a guest's email could walk in as them.
- The browser gets a private key once and sends it with every guest call; only a hash
  of it is stored. The same email asking again gets a new key (one row per email).
- In the room a guest's identity is "guest_<id>" and their name shows as "Name (guest)".
"""

import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.clients.bible import BibleProvider
from app.core.config import Settings
from app.core.constants import ROOM_TOKEN_TTL_SECONDS
from app.core.errors import AppError, not_found
from app.core.identity import guest_identity
from app.schemas.bible import BiblePassage, BibleTranslations
from app.schemas.guest import GuestJoinResult, GuestPass, GuestRequest
from app.schemas.room import ChatMessage, RaisedHand, ScriptureState
from app.schemas.study_question import StudyQuestion, StudyQuestionCreate
from app.services import attendance, bible, live_room, mics, study_questions

# Guests one session can hold, so a shared link cannot be used to flood the room.
MAX_GUESTS = 300
# New guest requests one session takes in a minute, so a share link that leaks onto a
# busy page or a script can't flood the waiting room.
GUEST_REQUESTS_PER_MINUTE = 30
SESSION_COLUMNS = (
    "id, org_id, host_id, title, kind, status, room_name, waiting_room, mic_policy, "
    "allow_guests, share_token"
)
GUEST_COLUMNS = "id, org_id, session_id, display_name, email, key_hash, status, decided_at"


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def _key_matches(guest: dict[str, Any], key: str | None) -> bool:
    return bool(key) and hmac.compare_digest(guest["key_hash"], _hash(key))


async def _session(db: AsyncClient, token: str) -> dict[str, Any]:
    """The session a share link points to, if it takes guests and is still running."""
    result = await (
        db.table("sessions").select(SESSION_COLUMNS).eq("share_token", token).limit(1).execute()
    )
    if not result.data:
        raise not_found("Session")
    session = result.data[0]
    org = await (
        db.table("organizations").select("status").eq("id", str(session["org_id"])).execute()
    )
    if not org.data or org.data[0]["status"] != "active":
        raise not_found("Session")
    if not session.get("allow_guests"):
        raise AppError(403, "This session is for church members. Sign in or create an account.")
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    return session


async def request(
    db: AsyncClient, token: str, data: GuestRequest, current_key: str | None = None
) -> GuestPass:
    """A guest asks to join. Returns their pass (with a fresh private key). `current_key`
    is the one they already hold, when they are coming back."""
    session = await _session(db, token)
    email = data.email.lower()
    key = secrets.token_urlsafe(32)
    found = await (
        db.table("session_guests")
        .select(GUEST_COLUMNS)
        .eq("session_id", str(session["id"]))
        .eq("email", email)
        .limit(1)
        .execute()
    )
    existing = found.data[0] if found.data else None
    open_door = not session.get("waiting_room")

    if existing:
        status = existing["status"]
        unproven = not open_door and not _key_matches(existing, current_key)
        if status in ("denied", "removed") or unproven:
            status = "waiting"  # asking again; a leader decides
        values = {"display_name": data.name, "key_hash": _hash(key), "status": status}
        if status == "waiting" and existing["status"] != "waiting":
            values["requested_at"] = _now()
        await db.table("session_guests").update(values).eq("id", existing["id"]).execute()
        guest_id = existing["id"]
    else:
        recent = await (
            db.table("session_guests")
            .select("id", count="exact")
            .eq("session_id", str(session["id"]))
            .gte("requested_at", (datetime.now(UTC) - timedelta(minutes=1)).isoformat())
            .execute()
        )
        if (recent.count or 0) >= GUEST_REQUESTS_PER_MINUTE:
            raise AppError(429, "Many people are joining right now. Try again in a minute.")
        count = await (
            db.table("session_guests")
            .select("id", count="exact")
            .eq("session_id", str(session["id"]))
            .execute()
        )
        if (count.count or 0) >= MAX_GUESTS:
            raise AppError(409, "This session has no more room for guests")
        status = "admitted" if open_door else "waiting"
        added = await (
            db.table("session_guests")
            .insert(
                {
                    "org_id": str(session["org_id"]),
                    "session_id": str(session["id"]),
                    "display_name": data.name,
                    "email": email,
                    "key_hash": _hash(key),
                    "status": status,
                    "requested_at": _now(),
                }
            )
            .execute()
        )
        guest_id = added.data[0]["id"]
    return GuestPass(
        guest_id=guest_id,
        key=key,
        status="admitted" if status == "admitted" else "waiting",
        display_name=data.name,
    )


async def _guest(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None
) -> tuple[dict[str, Any], dict[str, Any]]:
    """The session and the guest, after checking the guest's private key."""
    session = await _session(db, token)
    found = await (
        db.table("session_guests")
        .select(GUEST_COLUMNS)
        .eq("session_id", str(session["id"]))
        .eq("id", str(guest_id))
        .limit(1)
        .execute()
    )
    guest = found.data[0] if found.data else None
    if not guest or not _key_matches(guest, key):
        raise AppError(401, "This guest pass is not valid. Enter your name and email again.")
    return session, guest


def _require_in_room(guest: dict[str, Any]) -> None:
    if guest["status"] == "admitted":
        return
    if guest["status"] == "waiting":
        raise AppError(403, "A host has not let you in yet")
    raise AppError(403, "A host has taken you out of the room. You can ask to join again.")


def _token(
    settings: Settings,
    session: dict[str, Any],
    guest: dict[str, Any],
    sources: list[str] | None = None,
) -> str:
    policy = session.get("mic_policy") or "open"
    grants = api.VideoGrants(
        room=session["room_name"],
        room_join=True,
        room_admin=False,
        can_publish=session["kind"] != "livestream",
        can_publish_data=True,
        can_subscribe=True,
        can_publish_sources=sources
        if sources is not None
        else mics.token_sources(policy, host=False),
    )
    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(guest_identity(guest["id"]))
        .with_name(live_room.guest_label(guest["display_name"]))
        .with_metadata(json.dumps({"role": "guest"}))
        .with_ttl(timedelta(seconds=ROOM_TOKEN_TTL_SECONDS))
        .with_grants(grants)
    )
    return token.to_jwt()


async def join(
    db: AsyncClient, settings: Settings, token: str, guest_id: UUID, key: str | None
) -> GuestJoinResult:
    """A LiveKit token once the guest is let in, or `waiting` until then."""
    session, guest = await _guest(db, token, guest_id, key)
    identity = guest_identity(guest["id"])
    if guest["status"] == "waiting":
        return GuestJoinResult(status="waiting", identity=identity)
    _require_in_room(guest)
    await attendance.guest_arrived(db, guest, datetime.now(UTC))
    policy = session.get("mic_policy") or "open"
    return GuestJoinResult(
        status="admitted",
        token=_token(
            settings, session, guest, await mics.effective_sources(db, session, identity, False)
        ),
        url=settings.livekit_url,
        start_muted=mics.starts_muted(policy, host=False),
        identity=identity,
    )


async def list_messages(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None
) -> list[ChatMessage]:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await live_room.list_messages(db, session["org_id"], session["id"])


async def scripture_state(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None
) -> ScriptureState:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await live_room.scripture_state(db, session["org_id"], session["id"])


async def post_message(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None, body: str
) -> ChatMessage:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await live_room.post_message(
        db,
        session["org_id"],
        session,
        None,
        guest["display_name"],
        body,
        guest_id=guest["id"],
    )


async def list_hands(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None
) -> list[RaisedHand]:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await live_room.list_hands(db, session["org_id"], session["id"])


async def set_hand(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None, raised: bool
) -> None:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    await (
        db.table("session_guests")
        .update({"hand_raised_at": _now() if raised else None})
        .eq("id", str(guest["id"]))
        .execute()
    )


# --- The Bible --------------------------------------------------------------------------


async def get_passage(
    db: AsyncClient,
    provider: BibleProvider,
    token: str,
    guest_id: UUID,
    key: str | None,
    reference: str,
    translation: str | None,
) -> BiblePassage:
    _, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await bible.get_passage(db, provider, reference, translation)


async def list_translations(
    db: AsyncClient, provider: BibleProvider, token: str, guest_id: UUID, key: str | None
) -> BibleTranslations:
    _, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await bible.list_translations(provider)


async def verse_numbers(
    db: AsyncClient,
    provider: BibleProvider,
    token: str,
    guest_id: UUID,
    key: str | None,
    book: str,
    chapter: int,
    translation: str | None,
):
    _, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await bible.verse_numbers(provider, book, chapter, translation)


# --- The question box -------------------------------------------------------------------


async def list_questions(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None
) -> list[StudyQuestion]:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await study_questions.list_questions(
        db, session["org_id"], session["id"], guest_identity(guest["id"]), False
    )


async def ask_question(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None, data: StudyQuestionCreate
) -> StudyQuestion:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await study_questions.ask(
        db,
        session["org_id"],
        session,
        data,
        guest=guest,
        name=live_room.guest_label(guest["display_name"]),
    )


async def vote_question(
    db: AsyncClient, token: str, guest_id: UUID, key: str | None, question_id: UUID, on: bool
) -> StudyQuestion:
    session, guest = await _guest(db, token, guest_id, key)
    _require_in_room(guest)
    return await study_questions.vote(
        db, session["org_id"], session["id"], question_id, guest_identity(guest["id"]), on
    )
