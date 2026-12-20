from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import Db, OrgMember, get_current_user
from app.schemas.reminder import Reminder, ReminderCreate
from app.services import reminders as service

router = APIRouter(
    prefix="/orgs/{org_slug}/reminders",
    tags=["Reminders"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[Reminder])
async def list_reminders(ctx: OrgMember, db: Db):
    """The member's own reminders in this church that have not been sent yet."""
    return await service.list_reminders(db, ctx.org_id, ctx.user.id)


@router.post("", response_model=Reminder, status_code=201)
async def create_reminder(body: ReminderCreate, ctx: OrgMember, db: Db):
    return await service.create_reminder(db, ctx.org_id, ctx.user.id, body)


@router.delete("/{reminder_id}", status_code=204)
async def delete_reminder(reminder_id: UUID, ctx: OrgMember, db: Db) -> None:
    await service.delete_reminder(db, ctx.org_id, ctx.user.id, reminder_id)
