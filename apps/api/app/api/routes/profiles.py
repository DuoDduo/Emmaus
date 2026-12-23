"""Your own account: who you are and which churches you belong to."""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, Db, get_current_user
from app.schemas.common import AuthUser
from app.schemas.device import Device, DeviceCreate
from app.schemas.lifecycle import DeletionRequest, DeletionStatus
from app.schemas.profile import Me, ProfileUpdate
from app.services import lifecycle, organizations, push

router = APIRouter(prefix="/me", tags=["Account"], dependencies=[Depends(get_current_user)])


@router.get("", response_model=Me)
async def get_me(user: CurrentUser, db: Db):
    """The signed-in person, their churches and roles. Drives the church switcher."""
    churches = await organizations.my_churches(db, user.id)
    staff = await (
        db.table("platform_admins").select("profile_id").eq("profile_id", str(user.id)).execute()
    )
    return Me(
        id=user.id,
        display_name=user.display_name,
        email=user.email,
        is_platform_admin=bool(staff.data),
        churches=churches,
    )


@router.patch("", response_model=AuthUser)
async def update_me(body: ProfileUpdate, user: CurrentUser, db: Db):
    result = await (
        db.table("profiles")
        .update({"display_name": body.display_name})
        .eq("id", str(user.id))
        .execute()
    )
    return AuthUser.model_validate(result.data[0])


@router.get("/deletion-request", response_model=DeletionStatus)
async def get_deletion_request(user: CurrentUser, db: Db):
    return await lifecycle.deletion_status(db, user.id)


@router.post("/deletion-request", response_model=DeletionStatus)
async def request_deletion(body: DeletionRequest, user: CurrentUser, db: Db):
    """Ask Emmaus to delete your account. Owners must hand on or close their church first."""
    return await lifecycle.request_deletion(db, user, body.reason)


@router.delete("/deletion-request", response_model=DeletionStatus)
async def cancel_deletion(user: CurrentUser, db: Db):
    return await lifecycle.cancel_deletion(db, user)


@router.post("/devices", response_model=Device, status_code=201)
async def add_device(body: DeviceCreate, user: CurrentUser, db: Db):
    """Send this person's notices to this phone too. Safe to call each time the app opens."""
    return await push.register(db, user.id, body)


@router.delete("/devices", status_code=204)
async def remove_devices(user: CurrentUser, db: Db) -> None:
    """Stop sending to every phone (signing out everywhere)."""
    await push.remove_all(db, user.id)


@router.delete("/devices/{device_id}", status_code=204)
async def remove_device(device_id: UUID, user: CurrentUser, db: Db) -> None:
    """Stop sending to one phone (signing out on it, or turning notifications off)."""
    await push.remove(db, user.id, device_id)
