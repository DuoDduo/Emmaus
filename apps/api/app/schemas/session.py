from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import AwareDatetime, Field, StringConstraints, model_validator

from app.core.constants import MicPolicy, SessionKind, SessionStatus
from app.schemas.common import ApiModel

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
Passage = Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Capacity = Annotated[int, Field(ge=1, le=100000)]


class Session(ApiModel):
    """A session as the API returns it. The private room name is never included."""

    id: UUID
    group_id: UUID | None
    host_id: UUID
    title: str
    description: str | None = None
    kind: SessionKind
    status: SessionStatus
    starts_at: datetime
    ends_at: datetime | None
    passage: str | None
    waiting_room: bool
    # A leader lets each member in too, not only guests.
    members_wait: bool = False
    capacity: int | None = None
    recurrence_id: UUID | None = None
    mic_policy: MicPolicy = "open"
    # Set when the session goes live, so others see it is running and who opened it.
    started_at: datetime | None = None
    started_by_name: str | None = None
    # People may join from the share link with a name and email, without an account.
    allow_guests: bool = False


class SessionCreate(ApiModel):
    """Body of POST /sessions (leaders only)."""

    title: Title
    description: Description | None = None
    kind: SessionKind = "study"
    group_id: UUID | None = None
    starts_at: AwareDatetime
    ends_at: AwareDatetime | None = None
    passage: Passage | None = None
    waiting_room: bool = True
    members_wait: bool = False
    capacity: Capacity | None = None
    mic_policy: MicPolicy = "open"
    allow_guests: bool = False
    # Extra weekly copies after the first, e.g. 3 makes four sessions in a row.
    repeat_weekly: int = Field(default=0, ge=0, le=26)

    @model_validator(mode="after")
    def end_after_start(self) -> Self:
        if self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("The end time must be after the start time")
        return self


class SessionUpdate(ApiModel):
    """Body of PATCH /sessions/{id} (leaders). Only the fields sent are changed."""

    title: Title | None = None
    description: Description | None = None
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None
    passage: Passage | None = None
    waiting_room: bool | None = None
    members_wait: bool | None = None
    capacity: Capacity | None = None
    mic_policy: MicPolicy | None = None
    allow_guests: bool | None = None


class JoinToken(ApiModel):
    """Response of POST /sessions/{id}/join: what the browser needs to enter the room."""

    token: str
    url: str
