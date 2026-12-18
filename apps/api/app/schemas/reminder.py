from datetime import datetime
from uuid import UUID

from app.core.constants import ReminderChannel, ReminderOffsetMinutes
from app.schemas.common import ApiModel


class ReminderCreate(ApiModel):
    """Body of POST /reminders."""

    session_id: UUID
    minutes_before: ReminderOffsetMinutes
    channel: ReminderChannel = "email"


class Reminder(ApiModel):
    id: UUID
    session_id: UUID
    channel: ReminderChannel
    remind_at: datetime
    sent_at: datetime | None
