from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import AppSettings, Db, OrgLeader, OrgMember, Push, get_current_user
from app.schemas.notification import (
    AnnouncementCreate,
    AnnouncementResult,
    Notification,
    NotificationPreferences,
    NotificationPreferencesUpdate,
    UnreadCount,
)
from app.services import audit
from app.services import notifications as service

router = APIRouter(
    prefix="/orgs/{org_slug}",
    tags=["Notifications"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/notifications", response_model=list[Notification])
async def list_notifications(ctx: OrgMember, db: Db, unread: bool = False):
    """The caller's latest 50 notifications in this church, newest first."""
    return await service.list_notifications(db, ctx.org_id, ctx.user.id, unread)


@router.get("/notifications/unread-count", response_model=UnreadCount)
async def unread_count(ctx: OrgMember, db: Db):
    return UnreadCount(count=await service.unread_count(db, ctx.org_id, ctx.user.id))


@router.post("/notifications/read-all", status_code=204)
async def mark_all_read(ctx: OrgMember, db: Db) -> None:
    await service.mark_all_read(db, ctx.org_id, ctx.user.id)


@router.post("/notifications/{notification_id}/read", status_code=204)
async def mark_read(notification_id: UUID, ctx: OrgMember, db: Db) -> None:
    await service.mark_read(db, ctx.org_id, ctx.user.id, notification_id)


@router.get("/notification-preferences", response_model=NotificationPreferences)
async def get_preferences(ctx: OrgMember, db: Db):
    return await service.get_preferences(db, ctx.org_id, ctx.user.id)


@router.patch("/notification-preferences", response_model=NotificationPreferences)
async def update_preferences(body: NotificationPreferencesUpdate, ctx: OrgMember, db: Db):
    return await service.update_preferences(db, ctx.org_id, ctx.user.id, body)


@router.post("/announcements", response_model=AnnouncementResult, status_code=201)
async def announce(
    body: AnnouncementCreate, ctx: OrgLeader, db: Db, settings: AppSettings, push: Push
):
    """Leaders and above: tell every active member, in the app, on phones and by email."""
    count = await service.announce(
        db,
        ctx.org,
        ctx.user.id,
        body.title,
        body.body,
        body.send_email,
        settings.web_origin,
        push,
    )
    await audit.record(
        db,
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        action="announcement.sent",
        metadata={"title": body.title, "recipients": count},
    )
    return AnnouncementResult(recipients=count)
