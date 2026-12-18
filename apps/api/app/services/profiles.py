"""Member profiles: your own name, and roles (admins only)."""

from uuid import UUID

from supabase import AsyncClient

from app.core.constants import MemberRole
from app.core.errors import AppError, not_found
from app.schemas.common import AuthUser
from app.schemas.profile import Member

COLUMNS = "id, display_name, role, created_at"


async def update_display_name(db: AsyncClient, profile_id: UUID, display_name: str) -> AuthUser:
    result = await (
        db.table("profiles")
        .update({"display_name": display_name})
        .eq("id", str(profile_id))
        .execute()
    )
    return AuthUser.model_validate(result.data[0])


async def list_members(db: AsyncClient) -> list[Member]:
    """Everyone in the church, alphabetically."""
    result = await db.table("profiles").select(COLUMNS).order("display_name").execute()
    return [Member.model_validate(row) for row in result.data]


async def set_role(db: AsyncClient, admin_id: UUID, profile_id: UUID, role: MemberRole) -> Member:
    """Makes someone a member, leader or admin."""
    if admin_id == profile_id:
        # Stops the last admin from locking everyone out by accident.
        raise AppError(409, "You cannot change your own role")
    result = await db.table("profiles").update({"role": role}).eq("id", str(profile_id)).execute()
    if not result.data:
        raise not_found("Member")
    return Member.model_validate(result.data[0])
