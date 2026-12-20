"""Members ask to be reminded before a session.

A scheduled job (see docs/architecture.md) sends due reminders and sets sent_at.
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.schemas.reminder import Reminder, ReminderCreate
from app.services.sessions import get_session_row

COLUMNS = "id, session_id, channel, remind_at, sent_at"


async def list_reminders(db: AsyncClient, org_id: UUID, profile_id: UUID) -> list[Reminder]:
    """The member's reminders in this church that have not been sent yet."""
    result = await (
        db.table("reminders")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .is_("sent_at", "null")
        .order("remind_at")
        .execute()
    )
    return [Reminder.model_validate(row) for row in result.data]


async def create_reminder(
    db: AsyncClient, org_id: UUID, profile_id: UUID, data: ReminderCreate
) -> Reminder:
    """Creates or moves a reminder. One reminder per session and channel."""
    session = await get_session_row(db, org_id, data.session_id)
    starts_at = datetime.fromisoformat(session["starts_at"])
    remind_at = starts_at - timedelta(minutes=data.minutes_before)
    if remind_at < datetime.now(UTC):
        raise AppError(422, "That reminder time has already passed")

    row = {
        "org_id": str(org_id),
        "session_id": str(data.session_id),
        "profile_id": str(profile_id),
        "channel": data.channel,
        "remind_at": remind_at.isoformat(),
        "sent_at": None,
    }
    result = await (
        db.table("reminders").upsert(row, on_conflict="session_id,profile_id,channel").execute()
    )
    return Reminder.model_validate(result.data[0])


async def delete_reminder(
    db: AsyncClient, org_id: UUID, profile_id: UUID, reminder_id: UUID
) -> None:
    """Members can only delete their own reminders."""
    result = await (
        db.table("reminders")
        .delete()
        .eq("org_id", str(org_id))
        .eq("id", str(reminder_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Reminder")
