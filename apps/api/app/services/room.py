"""LiveKit join tokens."""

import json
from datetime import timedelta

from livekit import api

from app.core.config import Settings
from app.core.constants import ROOM_TOKEN_TTL_SECONDS, SessionKind
from app.schemas.common import AuthUser
from app.schemas.session import JoinToken


def create_room_token(
    settings: Settings, user: AuthUser, room_name: str, kind: SessionKind
) -> JoinToken:
    """A signed token that lets one member join one room for 2 hours.

    - Leaders can manage the room (mute others, remove people).
    - In a livestream, members watch and listen but cannot publish.
    - Everyone can send data messages (hand raise, reactions, Bible moves).
    """
    grants = api.VideoGrants(
        room=room_name,
        room_join=True,
        room_admin=user.is_leader,
        can_publish=user.is_leader or kind != "livestream",
        can_publish_data=True,
        can_subscribe=True,
    )
    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(str(user.id))
        .with_name(user.display_name)
        .with_metadata(json.dumps({"role": user.role}))
        .with_ttl(timedelta(seconds=ROOM_TOKEN_TTL_SECONDS))
        .with_grants(grants)
    )
    return JoinToken(token=token.to_jwt(), url=settings.livekit_url)
