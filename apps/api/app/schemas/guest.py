"""Guests: joining one session from its share link with a name and email, no account."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel
from app.schemas.organization import Email

GuestName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class GuestRequest(ApiModel):
    """POST /public/session-links/{token}/guests: who is asking to join."""

    name: GuestName
    email: Email


class GuestPass(ApiModel):
    """The guest's pass for this session. `key` is shown once; the browser keeps it to
    join, chat and raise a hand. Asking again with the same email gives a new key."""

    guest_id: UUID
    key: str
    status: Literal["admitted", "waiting"]
    display_name: str


class GuestJoinResult(ApiModel):
    """POST .../guests/{id}/join: a LiveKit token once a leader has let the guest in."""

    status: Literal["admitted", "waiting"]
    token: str | None = None
    url: str | None = None
    start_muted: bool = False
    identity: str
