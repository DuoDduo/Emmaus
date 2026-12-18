from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, Db, get_current_user
from app.schemas.reminder import Reminder, ReminderCreate
from app.services import reminders as service

# Sign-in is checked first, before any other dependency runs.
router = APIRouter(
    prefix="/reminders", tags=["Reminders"], dependencies=[Depends(get_current_user)]
)


@router.get("", response_model=list[Reminder])
async def list_reminders(db: Db, user: CurrentUser):
    """The member's own reminders that have not been sent yet."""
    return await service.list_reminders(db, user.id)


@router.post("", response_model=Reminder, status_code=201)
async def create_reminder(body: ReminderCreate, db: Db, user: CurrentUser):
    return await service.create_reminder(db, user.id, body)


@router.delete("/{reminder_id}", status_code=204)
async def delete_reminder(reminder_id: UUID, db: Db, user: CurrentUser) -> None:
    await service.delete_reminder(db, user.id, reminder_id)
