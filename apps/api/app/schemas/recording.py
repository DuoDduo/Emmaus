from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.core.constants import RecordingStatus
from app.schemas.common import ApiModel

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Speaker = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
SeriesText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]

# File types a browser can play inline. Anything else is refused before upload.
UploadType = Literal["video/mp4", "video/webm", "audio/mpeg", "audio/mp4", "audio/webm"]
MAX_UPLOAD_BYTES = 5 * 1024**3  # 5 GB, R2's limit for one presigned upload


class Chapter(ApiModel):
    id: UUID
    title: str
    start_seconds: int


class Recording(ApiModel):
    """A library item: a recorded session or an uploaded file. Played via a playback link."""

    id: UUID
    session_id: UUID | None = None
    session_title: str | None = None
    title: str
    description: str | None = None
    speaker: str | None = None
    series_id: UUID | None = None
    series_title: str | None = None
    published: bool = True
    source: Literal["live", "upload"] = "live"
    content_type: str | None = None
    status: RecordingStatus
    duration_seconds: int | None
    size_bytes: int | None = None
    started_at: datetime
    ended_at: datetime | None
    # Set on plans that keep items for a limited time: deleted automatically after this.
    expires_at: datetime | None = None


class RecordingDetail(Recording):
    chapters: list[Chapter] = []


class RecordingStart(ApiModel):
    """Body of POST /recordings (leaders only)."""

    session_id: UUID


class RecordingUpdate(ApiModel):
    """Body of PATCH /recordings/{id}. Send seriesId null to take it out of a series."""

    title: Title | None = None
    description: Description | None = None
    speaker: Speaker | None = None
    series_id: UUID | None = None
    published: bool | None = None


class UploadStart(ApiModel):
    """Body of POST /recordings/uploads."""

    title: Title
    file_name: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    content_type: UploadType
    size_bytes: int = Field(gt=0, le=MAX_UPLOAD_BYTES)
    speaker: Speaker | None = None
    description: Description | None = None
    series_id: UUID | None = None
    published: bool = True


class UploadTicket(ApiModel):
    """Where the browser PUTs the file (with the same Content-Type), then calls complete."""

    recording: Recording
    upload_url: str
    expires_at: datetime


class ChapterCreate(ApiModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    start_seconds: int = Field(ge=0, le=24 * 3600)


class Series(ApiModel):
    id: UUID
    title: str
    description: str | None = None
    item_count: int = 0


class SeriesWrite(ApiModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    description: SeriesText | None = None


class PlaybackLink(ApiModel):
    """Response of GET /recordings/{id}/playback."""

    url: str
    expires_at: datetime
