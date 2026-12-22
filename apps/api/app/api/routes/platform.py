"""Emmaus staff only: every church and account, the whole audit log, health, providers.

Who is staff, and their role, is kept in platform_admins (see app/api/deps.py).
"""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from app.api.deps import AppSettings, Db, PlatformAdmin, StaffAdmin, StaffOwner
from app.schemas.platform import (
    ChurchDecline,
    ChurchStatusUpdate,
    Health,
    PlatformAuditEntry,
    PlatformChurch,
    PlatformUser,
    ProviderStatus,
    UserSuspension,
)
from app.services import church_review, lifecycle
from app.services import platform as service

router = APIRouter(prefix="/platform", tags=["Platform admin"])

Search = Annotated[str, Query(max_length=80)]


@router.get("/churches", response_model=list[PlatformChurch])
async def list_churches(staff: PlatformAdmin, db: Db, q: Search = ""):
    return await service.list_churches(db, q)


@router.patch("/churches/{org_id}", response_model=PlatformChurch)
async def set_church_status(org_id: UUID, body: ChurchStatusUpdate, staff: StaffAdmin, db: Db):
    """Suspend, deactivate or reactivate a church. A reason is required and audited."""
    return await service.set_church_status(db, org_id, body.status, body.reason, staff.id)


@router.post("/churches/{org_id}/approve", response_model=PlatformChurch)
async def approve_church(org_id: UUID, staff: StaffAdmin, db: Db, settings: AppSettings):
    """Open a church that applied. Its owner is emailed."""
    await church_review.approve(db, settings, org_id, staff.id)
    return await _one_church(db, org_id)


@router.post("/churches/{org_id}/decline", response_model=PlatformChurch)
async def decline_church(
    org_id: UUID, body: ChurchDecline, staff: StaffAdmin, db: Db, settings: AppSettings
):
    """Turn down an application. The reason is emailed to the applicant and audited."""
    await church_review.decline(db, settings, org_id, staff.id, body.reason)
    return await _one_church(db, org_id)


async def _one_church(db: Db, org_id: UUID) -> PlatformChurch:
    churches = await service.list_churches(db)
    return next(church for church in churches if church.id == org_id)


@router.get("/users", response_model=list[PlatformUser])
async def list_users(staff: PlatformAdmin, db: Db, q: Search = ""):
    return await service.list_users(db, q)


@router.patch("/users/{profile_id}", response_model=PlatformUser)
async def set_user_suspended(profile_id: UUID, body: UserSuspension, staff: StaffAdmin, db: Db):
    return await service.set_user_suspended(db, profile_id, body.suspended, body.reason, staff.id)


@router.get("/audit", response_model=list[PlatformAuditEntry])
async def audit_log(
    staff: PlatformAdmin,
    db: Db,
    org_id: Annotated[UUID | None, Query(alias="orgId")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    before: datetime | None = None,
    action: Annotated[str | None, Query(max_length=80)] = None,
):
    """Newest first. `before` pages back in time; `action` filters by text in the action."""
    return await service.list_audit(db, org_id, limit, before, action)


@router.get("/health", response_model=Health)
async def health(staff: PlatformAdmin, db: Db):
    return await service.health(db)


@router.get("/providers", response_model=list[ProviderStatus])
async def providers(staff: PlatformAdmin, settings: AppSettings):
    return service.providers(settings)


@router.delete("/users/{profile_id}", status_code=204)
async def delete_user(profile_id: UUID, staff: StaffOwner, db: Db) -> None:
    """Delete an account whose owner asked for it (audited). Cannot be undone."""
    await lifecycle.delete_account(db, staff.user, profile_id)
