from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel


class JoinResult(ApiModel):
    """POST /sessions/{id}/join. Waiting people get no token until a leader admits them."""

    status: Literal["admitted", "waiting"]
    token: str | None = None
    url: str | None = None


class WaitingPerson(ApiModel):
    profile_id: UUID
    display_name: str
    requested_at: datetime


class ChatMessage(ApiModel):
    id: UUID
    profile_id: UUID | None
    display_name: str
    body: str
    created_at: datetime


class ChatCreate(ApiModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class RaisedHand(ApiModel):
    profile_id: UUID
    display_name: str
    raised_at: datetime


class HandUpdate(ApiModel):
    raised: bool
