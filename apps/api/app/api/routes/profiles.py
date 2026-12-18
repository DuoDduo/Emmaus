"""Your own profile (/me) and, for admins, everyone's roles (/members)."""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import Admin, CurrentUser, Db, get_current_user
from app.schemas.common import AuthUser
from app.schemas.profile import Member, ProfileUpdate, RoleUpdate
from app.services import profiles as service

me_router = APIRouter(prefix="/me", tags=["Profile"], dependencies=[Depends(get_current_user)])
members_router = APIRouter(
    prefix="/members", tags=["Members"], dependencies=[Depends(get_current_user)]
)


@me_router.get("", response_model=AuthUser)
async def get_me(user: CurrentUser):
    """Who is signed in, and their role. The web app uses it to show leader screens."""
    return user


@me_router.patch("", response_model=AuthUser)
async def update_me(body: ProfileUpdate, db: Db, user: CurrentUser):
    return await service.update_display_name(db, user.id, body.display_name)


@members_router.get("", response_model=list[Member])
async def list_members(db: Db, _admin: Admin):
    return await service.list_members(db)


@members_router.patch("/{profile_id}", response_model=Member)
async def set_role(profile_id: UUID, body: RoleUpdate, db: Db, admin: Admin):
    return await service.set_role(db, admin.id, profile_id, body.role)
