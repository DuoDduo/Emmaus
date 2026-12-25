from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.core.constants import MicPolicy
from app.schemas.common import ApiModel


class JoinResult(ApiModel):
    """POST /sessions/{id}/join. Waiting people get no token."""

    status: Literal["admitted", "waiting"]
    # Why they wait: no leader has started the session, or a leader must let them in. Apps
    # from before this only know `waiting`, and get in the same way by asking again.
    reason: Literal["not_started", "approval"] | None = None
    token: str | None = None
    url: str | None = None
    # Joining never activates the microphone, regardless of speaking permission.
    start_muted: bool = True


class MicPolicyUpdate(ApiModel):
    """PUT /room/mic-policy (leaders): change the session's microphone setting live."""

    mic_policy: MicPolicy


class SpeakUpdate(ApiModel):
    """POST /room/participants/{id}/speak (leaders): let one person use their mic, or not."""

    allowed: bool


class ScreenUpdate(ApiModel):
    """POST /room/participants/{id}/screen (leaders): let one person share their screen,
    or stop them."""

    allowed: bool


class ScriptureState(ApiModel):
    reference: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
        | None
    )
    translation: Annotated[str, StringConstraints(max_length=100)] | None = None


class WaitingPerson(ApiModel):
    # A member's profile id, or "guest_<id>" for a guest (see app/core/identity.py).
    profile_id: str
    display_name: str
    requested_at: datetime
    is_guest: bool = False


class ChatMessage(ApiModel):
    id: UUID
    # The sender's room identity: profile id, or "guest_<id>" for a guest.
    profile_id: str | None
    display_name: str
    body: str
    created_at: datetime


class ChatCreate(ApiModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class RaisedHand(ApiModel):
    profile_id: str
    display_name: str
    raised_at: datetime
    is_guest: bool = False


class HandUpdate(ApiModel):
    raised: bool
