from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.schemas.common import ApiModel


class Notification(ApiModel):
    id: UUID
    kind: str
    title: str
    body: str | None = None
    link: str | None = None
    read_at: datetime | None = None
    created_at: datetime


class UnreadCount(ApiModel):
    count: int


class NotificationPreferences(ApiModel):
    email_reminders: bool = True
    email_announcements: bool = True
    in_app: bool = True


class NotificationPreferencesUpdate(ApiModel):
    email_reminders: bool | None = None
    email_announcements: bool | None = None
    in_app: bool | None = None


class AnnouncementCreate(ApiModel):
    """A pastor's message to every active member of the church."""

    title: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=1, max_length=1000)
    send_email: bool = True


class AnnouncementResult(ApiModel):
    recipients: int
