"""Who may use their microphone in a session, Zoom style.

Each session has a microphone setting (`sessions.mic_policy`, chosen when it is
planned and changeable live by a leader):

- open: everyone joins with the mic on and can mute or unmute.
- muted_on_join: everyone joins muted and can unmute themselves.
- hosts_only: everyone joins muted and cannot unmute until a host lets them speak.

Hosts are never held back: pastors, admins and owners of the church, and the leader who
planned the session. "Cannot unmute" is enforced by LiveKit itself: the person's token
(and, when it changes live, their room permissions) leaves out the microphone.
"""

import json
from typing import Any
from uuid import UUID

from livekit import api
from supabase import AsyncClient

from app.core.constants import MicPolicy, OrgRole, SessionKind
from app.core.errors import AppError
from app.core.permissions import has_role

AUDIO = 0  # TrackType.AUDIO
# Token grants use these names; room permissions use the TrackSource enum.
SOURCES_WITHOUT_MIC = ["camera", "screen_share", "screen_share_audio"]
_PERMISSION_SOURCES = {
    "camera": api.TrackSource.CAMERA,
    "microphone": api.TrackSource.MICROPHONE,
    "screen_share": api.TrackSource.SCREEN_SHARE,
    "screen_share_audio": api.TrackSource.SCREEN_SHARE_AUDIO,
}


def is_host(role: OrgRole, kind: SessionKind, host_id: Any, profile_id: Any) -> bool:
    """Pastors and above, and the session's own host, always keep their microphone. In a
    livestream only leaders can broadcast at all, so they count as hosts there."""
    if has_role(role, "pastor") or str(host_id) == str(profile_id):
        return True
    return kind == "livestream" and has_role(role, "leader")


def token_sources(policy: MicPolicy, host: bool) -> list[str] | None:
    """What a joining person may publish. None means no limit beyond the usual rules."""
    if policy == "hosts_only" and not host:
        return SOURCES_WITHOUT_MIC
    return None


def starts_muted(policy: MicPolicy, host: bool) -> bool:
    """Whether the browser should join with the microphone off."""
    return policy != "open" and not host


def _permission(mic: bool) -> Any:
    names = [*SOURCES_WITHOUT_MIC, "microphone"] if mic else SOURCES_WITHOUT_MIC
    return api.ParticipantPermission(
        can_subscribe=True,
        can_publish=True,
        can_publish_data=True,
        can_publish_sources=[_PERMISSION_SOURCES[name] for name in names],
    )


def _role_of(participant: Any) -> OrgRole:
    try:
        role = json.loads(participant.metadata or "{}").get("role", "member")
    except ValueError:
        role = "member"
    return role if role in ("member", "leader", "pastor", "admin", "owner") else "member"


async def _participants(livekit: Any, room_name: str) -> list[Any]:
    try:
        result = await livekit.room.list_participants(api.ListParticipantsRequest(room=room_name))
    except api.TwirpError:
        return []  # nobody is in the room yet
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
        if track.type == AUDIO and not track.muted:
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
    await (
        db.table("sessions")
        .update({"mic_policy": policy})
        .eq("org_id", str(org_id))
        .eq("id", str(session["id"]))
        .execute()
    )
    room = session["room_name"]
    allow = policy != "hosts_only"
    for participant in _guests(session, await _participants(livekit, room)):
        if not allow:
            await _mute_tracks(livekit, room, participant.identity, participant)
        await livekit.room.update_participant(
            api.UpdateParticipantRequest(
                room=room, identity=participant.identity, permission=_permission(allow)
            )
        )


async def allow_speaking(
    livekit: Any, session: dict[str, Any], profile_id: UUID, allowed: bool
) -> None:
    """Lets one guest use their microphone (for example after raising a hand), or takes
    it away again and mutes them. Lasts until they leave the room."""
    room = session["room_name"]
    identity = str(profile_id)
    try:
        participant = await livekit.room.get_participant(
            api.RoomParticipantIdentity(room=room, identity=identity)
        )
    except api.TwirpError as exc:
        raise AppError(404, "That person is not in the room") from exc
    if not allowed:
        await _mute_tracks(livekit, room, identity, participant)
    await livekit.room.update_participant(
        api.UpdateParticipantRequest(room=room, identity=identity, permission=_permission(allowed))
    )
