from datetime import datetime
from uuid import UUID

from app.core.constants import RecordingStatus
from app.schemas.common import ApiModel


class Recording(ApiModel):
    """A recording as the API returns it. The file is fetched through a playback link."""

    id: UUID
    session_id: UUID
    session_title: str
    status: RecordingStatus
    duration_seconds: int | None
    started_at: datetime
    ended_at: datetime | None


class RecordingStart(ApiModel):
    """Body of POST /recordings (leaders only)."""

    session_id: UUID


class PlaybackLink(ApiModel):
    """Response of GET /recordings/{id}/playback."""

    url: str
    expires_at: datetime
