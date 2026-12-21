"""Emmaus staff only: every church and account, the whole audit log, health, providers.

Who is staff is kept in the platform_admins table, changed only with SQL.
"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from app.api.deps import AppSettings, Db, PlatformAdmin
from app.schemas.platform import (
    ChurchStatusUpdate,
    Health,
    PlatformAuditEntry,
    PlatformChurch,
    PlatformUser,
    ProviderStatus,
    UserSuspension,
)
from app.services import lifecycle
from app.services import platform as service

router = APIRouter(prefix="/platform", tags=["Platform admin"])

Search = Annotated[str, Query(max_length=80)]


@router.get("/churches", response_model=list[PlatformChurch])
async def list_churches(staff: PlatformAdmin, db: Db, q: Search = ""):
    return await service.list_churches(db, q)


@router.patch("/churches/{org_id}", response_model=PlatformChurch)
async def set_church_status(org_id: UUID, body: ChurchStatusUpdate, staff: PlatformAdmin, db: Db):
    """Suspend, deactivate or reactivate a church. A reason is required and audited."""
    return await service.set_church_status(db, org_id, body.status, body.reason, staff.id)


@router.get("/users", response_model=list[PlatformUser])
async def list_users(staff: PlatformAdmin, db: Db, q: Search = ""):
    return await service.list_users(db, q)


@router.patch("/users/{profile_id}", response_model=PlatformUser)
async def set_user_suspended(profile_id: UUID, body: UserSuspension, staff: PlatformAdmin, db: Db):
    return await service.set_user_suspended(db, profile_id, body.suspended, body.reason, staff.id)


@router.get("/audit", response_model=list[PlatformAuditEntry])
async def audit_log(
    staff: PlatformAdmin,
    db: Db,
    org_id: Annotated[UUID | None, Query(alias="orgId")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
):
    return await service.list_audit(db, org_id, limit)


@router.get("/health", response_model=Health)
async def health(staff: PlatformAdmin, db: Db):
    return await service.health(db)


@router.get("/providers", response_model=list[ProviderStatus])
async def providers(staff: PlatformAdmin, settings: AppSettings):
    return service.providers(settings)


@router.delete("/users/{profile_id}", status_code=204)
async def delete_user(profile_id: UUID, staff: PlatformAdmin, db: Db) -> None:
    """Delete an account whose owner asked for it (audited). Cannot be undone."""
    await lifecycle.delete_account(db, staff, profile_id)
