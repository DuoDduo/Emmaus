"""LiveKit join tokens."""

import json
from datetime import timedelta

from livekit import api

from app.core.config import Settings
from app.core.constants import ROOM_TOKEN_TTL_SECONDS, OrgRole, SessionKind
from app.core.permissions import has_role
from app.schemas.common import AuthUser
from app.schemas.session import JoinToken


def create_room_token(
    settings: Settings,
    user: AuthUser,
    role: OrgRole,
    room_name: str,
    kind: SessionKind,
    sources: list[str] | None = None,
) -> JoinToken:
    """A signed token that lets one member join one room for 2 hours.

    - Leaders (and above, in this church) can manage the room.
    - In a livestream, members watch and listen but cannot publish.
    - Everyone can send data messages (hand raise, reactions, Bible moves).
    - `sources`, when given, limits what they may publish (the session's microphone
      setting leaves out the microphone for guests; see services/mics.py).
    """
    is_leader = has_role(role, "leader")
    grants = api.VideoGrants(
        room=room_name,
        room_join=True,
        room_admin=is_leader,
        can_publish=is_leader or kind != "livestream",
        can_publish_data=True,
        can_subscribe=True,
        can_publish_sources=sources,
    )
    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(str(user.id))
        .with_name(user.display_name)
        .with_metadata(json.dumps({"role": role}))
        .with_ttl(timedelta(seconds=ROOM_TOKEN_TTL_SECONDS))
        .with_grants(grants)
    )
    return JoinToken(token=token.to_jwt(), url=settings.livekit_url)
