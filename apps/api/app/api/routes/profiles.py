"""Your own account: who you are and which churches you belong to."""

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, Db, get_current_user
from app.schemas.common import AuthUser
from app.schemas.profile import Me, ProfileUpdate
from app.services import organizations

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
