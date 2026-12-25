"""Who may use their microphone in a session, Zoom style.

Each session has a microphone setting (`sessions.mic_policy`, chosen when it is
planned and changeable live by a leader):

- open: everyone may turn their microphone on or off after joining muted.
- muted_on_join: legacy setting with the same privacy-first join behavior as open.
- hosts_only: everyone joins muted and cannot unmute until a host lets them speak.

Hosts are never held back: every leader of the church (leaders, pastors, admins and
owners) and the person who planned the session. "Cannot unmute" is enforced by LiveKit
itself: the person's token (and, when it changes live, their room permissions) leaves out
the microphone.

Screen sharing works the same way, without a setting: hosts can always share their
screen, and everyone else (members and guests) can only once a host lets them. Their
token leaves out screen sharing; `allow_screen` adds it for one person until they leave.
"""

import json
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.core.constants import MicPolicy, OrgRole, SessionKind
from app.core.errors import AppError
from app.core.identity import parse_identity
from app.core.permissions import has_role

# Token grants use these names; room permissions use the TrackSource enum.
SCREEN = ["screen_share", "screen_share_audio"]
_SCREEN_SOURCES = (api.TrackSource.SCREEN_SHARE, api.TrackSource.SCREEN_SHARE_AUDIO)
_PERMISSION_SOURCES = {
    "camera": api.TrackSource.CAMERA,
    "microphone": api.TrackSource.MICROPHONE,
    "screen_share": api.TrackSource.SCREEN_SHARE,
    "screen_share_audio": api.TrackSource.SCREEN_SHARE_AUDIO,
}


def is_host(role: OrgRole, kind: SessionKind, host_id: Any, profile_id: Any) -> bool:
    """Every leader of the church (leader and above) and the session's own host always
    keep their microphone. `kind` is kept for callers; it does not change the answer."""
    del kind
    return has_role(role, "leader") or str(host_id) == str(profile_id)


def token_sources(policy: MicPolicy, host: bool) -> list[str] | None:
    """What a joining person may publish. None means no limit beyond the usual rules.
    Only hosts may share their screen when they join; others need a host's say-so."""
    if host:
        return None
    if policy == "hosts_only":
        return ["camera"]
    return ["camera", "microphone"]


def starts_muted(policy: MicPolicy, host: bool) -> bool:
    """Joining never grants consent to publish, including for hosts."""
    return True


async def override(db: AsyncClient, session: dict[str, Any], identity: str, allowed: bool) -> None:
    kind, person = parse_identity(identity)
    table, column = (
        ("session_guests", "id") if kind == "guest" else ("room_admissions", "profile_id")
    )
    result = await (
        db.table(table)
        .update({"mic_allowed": allowed})
        .eq("org_id", str(session["org_id"]))
        .eq("session_id", str(session["id"]))
        .eq(column, str(person))
        .execute()
    )
    if not result.data:
        raise AppError(404, "Participant is not in this session")


async def _end_allowances(db: AsyncClient, session: dict[str, Any]) -> None:
    """Forgets who was let speak earlier, so "only hosts" means it. Blocks stay."""
    for table in ("room_admissions", "session_guests"):
        await (
            db.table(table)
            .update({"mic_allowed": None})
            .eq("org_id", str(session["org_id"]))
            .eq("session_id", str(session["id"]))
            .eq("mic_allowed", True)
            .execute()
        )


async def effective_sources(
    db: AsyncClient, session: dict[str, Any], identity: str, host: bool
) -> list[str] | None:
    if host:
        return None
    kind, person = parse_identity(identity)
    table, column = (
        ("session_guests", "id") if kind == "guest" else ("room_admissions", "profile_id")
    )
    result = await (
        db.table(table)
        .select("mic_allowed")
        .eq("org_id", str(session["org_id"]))
        .eq("session_id", str(session["id"]))
        .eq(column, str(person))
        .limit(1)
        .execute()
    )
    value = result.data[0].get("mic_allowed") if result.data else None
    if value is None:
        return token_sources(session.get("mic_policy") or "open", False)
    return ["camera", *(["microphone"] if value else [])]


def _permission(mic: bool, screen: bool) -> Any:
    names = ["camera", *(["microphone"] if mic else []), *(SCREEN if screen else [])]
    return api.ParticipantPermission(
        can_subscribe=True,
        can_publish=True,
        can_publish_data=True,
        can_publish_sources=[_PERMISSION_SOURCES[name] for name in names],
    )


def _allowed(participant: Any, source: str) -> bool:
    """Whether the person may publish this source now. An empty list means anything, as
    LiveKit reads it."""
    permission = getattr(participant, "permission", None)
    if getattr(permission, "can_publish", None) is False:
        return False
    sources = list(getattr(permission, "can_publish_sources", None) or [])
    return not sources or _PERMISSION_SOURCES[source] in sources


def _role_of(participant: Any) -> OrgRole:
    try:
        role = json.loads(participant.metadata or "{}").get("role", "member")
    except ValueError:
        role = "member"
    return role if role in ("member", "leader", "pastor", "admin", "owner") else "member"


async def _participants(livekit: Any, room_name: str) -> list[Any]:
    try:
        result = await livekit.room.list_participants(api.ListParticipantsRequest(room=room_name))
    except api.TwirpError as exc:
        if exc.code == "not_found":
            return []  # The room has not been created yet.
        raise AppError(503, "Could not check room participants. Try again.") from exc
    return list(result.participants)


def _guests(session: dict[str, Any], participants: list[Any]) -> list[Any]:
    """People in the room who are not hosts. A livestream has none to manage: its
    viewers cannot publish at all."""
    kind = session["kind"]
    if kind == "livestream":
        return []
    return [
        p for p in participants if not is_host(_role_of(p), kind, session["host_id"], p.identity)
    ]


async def _mute_tracks(livekit: Any, room_name: str, identity: str, participant: Any) -> int:
    muted = 0
    for track in participant.tracks:
        if getattr(track, "source", None) == api.TrackSource.MICROPHONE and not track.muted:
            await livekit.room.mute_published_track(
                api.MuteRoomTrackRequest(
                    room=room_name,
                    identity=identity,
                    track_sid=track.sid,
                    muted=True,
                )
            )
            muted += 1
    return muted


async def mute_all(livekit: Any, session: dict[str, Any]) -> int:
    """Mutes every guest's microphone (hosts keep theirs). Returns how many were muted.
    Guests can unmute again unless the setting is hosts_only."""
    room = session["room_name"]
    count = 0
    for participant in _guests(session, await _participants(livekit, room)):
        count += await _mute_tracks(livekit, room, participant.identity, participant)
    return count


async def set_policy(
    db: AsyncClient, livekit: Any, org_id: UUID, session: dict[str, Any], policy: MicPolicy
) -> None:
    """Saves the new setting (people who join later follow it) and applies it to everyone
    already in the room: hosts_only takes the microphone away from guests and mutes them;
    the other settings give it back."""
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer running")
    room = session["room_name"]
    participants = await _participants(livekit, room)
    await (
        db.table("sessions")
        .update({"mic_policy": policy})
        .eq("org_id", str(org_id))
        .eq("id", str(session["id"]))
        .execute()
    )
    if policy == "hosts_only":
        await _end_allowances(db, session)
    failed = 0
    for participant in _guests(session, participants):
        try:
            sources = await effective_sources(
                db, {**session, "mic_policy": policy}, participant.identity, False
            )
            allow = sources is None or "microphone" in sources
            if not allow:
                await _mute_tracks(livekit, room, participant.identity, participant)
            screen = _allowed(participant, "screen_share")
            await livekit.room.update_participant(
                api.UpdateParticipantRequest(
                    room=room, identity=participant.identity, permission=_permission(allow, screen)
                )
            )
        except api.TwirpError:
            failed += 1
    if failed:
        raise AppError(
            503, f"Policy saved, but {failed} participant updates failed. Retry applying it."
        )


async def _get(livekit: Any, room: str, identity: str) -> Any:
    try:
        return await livekit.room.get_participant(
            api.RoomParticipantIdentity(room=room, identity=identity)
        )
    except api.TwirpError as exc:
        if exc.code == "not_found":
            raise AppError(404, "That person is not in the room") from exc
        raise AppError(503, "Could not check that participant. Try again.") from exc


async def mute_person(livekit: Any, session: dict[str, Any], identity: str) -> int:
    """Mutes one person's microphone, a leader's too (an open microphone nobody is at).
    They can turn it on again themselves."""
    participant = await _get(livekit, session["room_name"], identity)
    return await _mute_tracks(livekit, session["room_name"], identity, participant)


async def allow_speaking(
    db: AsyncClient, livekit: Any, session: dict[str, Any], profile_id: UUID | str, allowed: bool
) -> None:
    """Lets one guest use their microphone (for example after raising a hand), or takes
    it away again and mutes them. It is remembered if they leave and come back; letting
    someone speak ends when a leader next chooses "only hosts"."""
    room = session["room_name"]
    identity = str(profile_id)
    participant = await _get(livekit, room, identity)
    if session["kind"] == "livestream":
        raise AppError(409, "Audience microphones are unavailable in a livestream")
    if is_host(_role_of(participant), session["kind"], session["host_id"], identity):
        raise AppError(409, "Hosts retain microphone access")
    if not allowed:
        # Deny fresh tokens even if the subsequent LiveKit operation fails.
        await override(db, session, identity, False)
        await _mute_tracks(livekit, room, identity, participant)
    screen = _allowed(participant, "screen_share")
    await livekit.room.update_participant(
        api.UpdateParticipantRequest(
            room=room, identity=identity, permission=_permission(allowed, screen)
        )
    )
    if allowed:
        await override(db, session, identity, True)


async def allow_screen(
    livekit: Any, session: dict[str, Any], identity: str, allowed: bool
) -> None:
    """Lets one member or guest share their screen, or stops them (their screen leaves
    everyone's view at once). Lasts until they leave the room. Their microphone stays as
    it was."""
    if session["kind"] == "livestream":
        raise AppError(409, "In a livestream only leaders can share their screen")
    room = session["room_name"]
    participant = await _get(livekit, room, identity)
    if is_host(_role_of(participant), session["kind"], session["host_id"], identity):
        raise AppError(409, "Hosts can always share their screen")
    if not allowed:
        for track in participant.tracks:
            if getattr(track, "source", None) in _SCREEN_SOURCES and not track.muted:
                await livekit.room.mute_published_track(
                    api.MuteRoomTrackRequest(
                        room=room, identity=identity, track_sid=track.sid, muted=True
                    )
                )
    mic = _allowed(participant, "microphone")
    await livekit.room.update_participant(
        api.UpdateParticipantRequest(
            room=room, identity=identity, permission=_permission(mic, allowed)
        )
    )
