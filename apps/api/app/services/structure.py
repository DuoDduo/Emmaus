"""A church's structure: campuses and groups (ministries, departments, small groups).

Every query is filtered by org_id; ids from another church are simply not found.
Campus numbers are limited by the plan (plans.limits.campuses).
"""

from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.constants import UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.schemas.church_structure import (
    Campus,
    CampusCreate,
    CampusUpdate,
    Group,
    GroupCreate,
    GroupMember,
    GroupMemberAdd,
    GroupUpdate,
)
from app.services import entitlements

CAMPUS_COLUMNS = "id, name, address, timezone"
GROUP_COLUMNS = "id, name, description, kind, campus_id, leader_id"


def _duplicate(exc: Exception) -> bool:
    return UNIQUE_VIOLATION in str(getattr(exc, "code", "")) or "duplicate" in str(exc).lower()


# --- Campuses --------------------------------------------------------------------------


async def list_campuses(db: AsyncClient, org_id: UUID) -> list[Campus]:
    result = await (
        db.table("campuses")
        .select(CAMPUS_COLUMNS)
        .eq("org_id", str(org_id))
        .order("name")
        .execute()
    )
    return [Campus.model_validate(row) for row in result.data]


async def _campus(db: AsyncClient, org_id: UUID, campus_id: UUID) -> dict[str, Any]:
    result = await (
        db.table("campuses")
        .select(CAMPUS_COLUMNS)
        .eq("org_id", str(org_id))
        .eq("id", str(campus_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Campus")
    return result.data[0]


async def create_campus(db: AsyncClient, org_id: UUID, data: CampusCreate) -> Campus:
    existing = await list_campuses(db, org_id)
    limit = (await entitlements.plan_limits(db, org_id)).get("campuses")
    if limit is not None and len(existing) >= int(limit):
        raise AppError(403, f"Your church's plan allows {limit} campus(es). Upgrade to add more.")
    if any(campus.name.lower() == data.name.lower() for campus in existing):
        raise AppError(409, "A campus with that name already exists")
    try:
        result = await (
            db.table("campuses")
            .insert({"org_id": str(org_id), **data.model_dump(exclude_none=True)})
            .execute()
        )
    except Exception as exc:
        if _duplicate(exc):
            raise AppError(409, "A campus with that name already exists") from exc
        raise
    return Campus.model_validate(result.data[0])


async def update_campus(
    db: AsyncClient, org_id: UUID, campus_id: UUID, data: CampusUpdate
) -> Campus:
    current = await _campus(db, org_id, campus_id)
    changes = data.model_dump(exclude_none=True)
    if not changes:
        return Campus.model_validate(current)
    result = await (
        db.table("campuses")
        .update(changes)
        .eq("org_id", str(org_id))
        .eq("id", str(campus_id))
        .execute()
    )
    return Campus.model_validate(result.data[0])


async def delete_campus(db: AsyncClient, org_id: UUID, campus_id: UUID) -> None:
    """Groups on this campus stay; the database clears their campus."""
    await _campus(db, org_id, campus_id)
    await (
        db.table("campuses").delete().eq("org_id", str(org_id)).eq("id", str(campus_id)).execute()
    )


# --- Groups ------------------------------------------------------------------------------


async def list_groups(db: AsyncClient, org_id: UUID) -> list[Group]:
    result = await (
        db.table("groups").select(GROUP_COLUMNS).eq("org_id", str(org_id)).order("name").execute()
    )
    groups = []
    for row in result.data:
        count = await (
            db.table("group_members")
            .select("profile_id", count="exact")
            .eq("group_id", row["id"])
            .execute()
        )
        groups.append(Group.model_validate({**row, "member_count": count.count or 0}))
    return groups


async def get_group(db: AsyncClient, org_id: UUID, group_id: UUID) -> dict[str, Any]:
    result = await (
        db.table("groups")
        .select(GROUP_COLUMNS)
        .eq("org_id", str(org_id))
        .eq("id", str(group_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Group")
    return result.data[0]


async def require_active_member(db: AsyncClient, org_id: UUID, profile_id: UUID) -> None:
    result = await (
        db.table("organization_members")
        .select("profile_id")
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Member")


async def _check_group(
    db: AsyncClient,
    org_id: UUID,
    data: GroupCreate | GroupUpdate,
    group_id: UUID | None = None,
) -> None:
    """Names are unique per church; the campus and leader must be in the same church."""
    if data.name:
        result = await db.table("groups").select("id, name").eq("org_id", str(org_id)).execute()
        for row in result.data:
            if row["name"].lower() == data.name.lower() and row["id"] != str(group_id):
                raise AppError(409, "A group with that name already exists")
    if data.campus_id:
        await _campus(db, org_id, data.campus_id)
    if data.leader_id:
        await require_active_member(db, org_id, data.leader_id)


async def create_group(db: AsyncClient, org_id: UUID, data: GroupCreate) -> Group:
    await _check_group(db, org_id, data)
    row = {"org_id": str(org_id), **data.model_dump(mode="json", exclude_none=True)}
    result = await db.table("groups").insert(row).execute()
    return Group.model_validate(result.data[0])


async def update_group(db: AsyncClient, org_id: UUID, group_id: UUID, data: GroupUpdate) -> Group:
    current = await get_group(db, org_id, group_id)
    await _check_group(db, org_id, data, group_id)
    changes = data.model_dump(mode="json", exclude_none=True)
    if not changes:
        return Group.model_validate(current)
    result = await (
        db.table("groups")
        .update(changes)
        .eq("org_id", str(org_id))
        .eq("id", str(group_id))
        .execute()
    )
    return Group.model_validate(result.data[0])


async def delete_group(db: AsyncClient, org_id: UUID, group_id: UUID) -> None:
    await get_group(db, org_id, group_id)
    await db.table("groups").delete().eq("org_id", str(org_id)).eq("id", str(group_id)).execute()


async def list_group_members(db: AsyncClient, org_id: UUID, group_id: UUID) -> list[GroupMember]:
    await get_group(db, org_id, group_id)
    result = await (
        db.table("group_members")
        .select("profile_id, role, profiles!profile_id(display_name)")
        .eq("group_id", str(group_id))
        .execute()
    )
    members = [
        GroupMember(
            profile_id=row["profile_id"],
            display_name=(row.get("profiles") or {}).get("display_name") or "Member",
            role=row.get("role") or "member",
        )
        for row in result.data
    ]
    return sorted(members, key=lambda member: member.display_name.lower())


async def add_group_member(
    db: AsyncClient, org_id: UUID, group_id: UUID, data: GroupMemberAdd
) -> None:
    await get_group(db, org_id, group_id)
    await require_active_member(db, org_id, data.profile_id)
    await (
        db.table("group_members")
        .upsert(
            {"group_id": str(group_id), "profile_id": str(data.profile_id), "role": data.role},
            on_conflict="group_id,profile_id",
        )
        .execute()
    )


async def remove_group_member(
    db: AsyncClient, org_id: UUID, group_id: UUID, profile_id: UUID
) -> None:
    await get_group(db, org_id, group_id)
    result = await (
        db.table("group_members")
        .delete()
        .eq("group_id", str(group_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Group member")
