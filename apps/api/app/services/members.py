"""People in a church: the directory, roles, join requests and removal."""

from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.constants import MembershipStatus, OrgRole
from app.core.errors import AppError, not_found
from app.core.permissions import has_role, refusal_to_assign_role, refusal_to_remove
from app.core.rows import all_rows, chunks
from app.schemas.common import AuthUser
from app.schemas.profile import Member
from app.services import audit, entitlements

COLUMNS = "profile_id, role, status, joined_at, profiles!profile_id(display_name, email)"


def _to_member(row: dict[str, Any], show_email: bool) -> Member:
    profile = row.get("profiles") or {}
    return Member(
        id=row["profile_id"],
        display_name=profile.get("display_name", "Member"),
        role=row["role"],
        status=row["status"],
        joined_at=row["joined_at"],
        email=profile.get("email") if show_email else None,
    )


async def list_members(
    db: AsyncClient, org_id: UUID, viewer_role: OrgRole, status: MembershipStatus = "active"
) -> list[Member]:
    """The directory. Email addresses are shown to pastors and above only."""
    rows = await all_rows(
        lambda: (
            db.table("organization_members")
            .select(COLUMNS)
            .eq("org_id", str(org_id))
            .eq("status", status)
        ),
        "profile_id",
    )
    show_email = has_role(viewer_role, "pastor")
    members = [_to_member(row, show_email) for row in rows]
    return sorted(members, key=lambda member: member.display_name.lower())


async def get_membership(db: AsyncClient, org_id: UUID, profile_id: UUID) -> dict[str, Any] | None:
    result = await (
        db.table("organization_members")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _require(db: AsyncClient, org_id: UUID, profile_id: UUID) -> dict[str, Any]:
    row = await get_membership(db, org_id, profile_id)
    if not row:
        raise not_found("Member")
    return row


def _scope(db: AsyncClient, org_id: UUID, profile_id: UUID) -> Any:
    """organization_members filtered to one person in one church."""
    return lambda query: query.eq("org_id", str(org_id)).eq("profile_id", str(profile_id))


async def set_role(
    db: AsyncClient,
    org_id: UUID,
    actor: AuthUser,
    actor_role: OrgRole,
    target_id: UUID,
    new_role: OrgRole,
) -> Member:
    if target_id == actor.id:
        raise AppError(409, "You cannot change your own role")
    target = await _require(db, org_id, target_id)
    refusal = refusal_to_assign_role(actor_role, target["role"], new_role)
    if refusal:
        raise AppError(403, refusal)

    if target["role"] == "member" and new_role != "member":
        await entitlements.require_leader_room(db, org_id)

    scoped = _scope(db, org_id, target_id)
    await scoped(db.table("organization_members").update({"role": new_role})).execute()
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor.id,
        action="member.role_changed",
        target_type="profile",
        target_id=target_id,
        metadata={"from": target["role"], "to": new_role},
    )
    return _to_member({**target, "role": new_role}, show_email=True)


async def remove(
    db: AsyncClient, org_id: UUID, actor: AuthUser, actor_role: OrgRole, target_id: UUID
) -> None:
    """Removes someone from the church, or lets a member leave."""
    is_self = target_id == actor.id
    target = await _require(db, org_id, target_id)
    refusal = refusal_to_remove(actor_role, target["role"], is_self=is_self)
    if refusal:
        raise AppError(403, refusal)

    scoped = _scope(db, org_id, target_id)
    await scoped(db.table("organization_members").delete()).execute()
    # Their reminders for this church's sessions would otherwise still be sent.
    await scoped(db.table("reminders").delete()).execute()
    # Their places in this church's groups go too, so nothing comes back if they rejoin.
    groups = await db.table("groups").select("id").eq("org_id", str(org_id)).execute()
    for ids in chunks([group["id"] for group in groups.data]):
        await (
            db.table("group_members")
            .delete()
            .eq("profile_id", str(target_id))
            .in_("group_id", ids)
            .execute()
        )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor.id,
        action="member.left" if is_self else "member.removed",
        target_type="profile",
        target_id=target_id,
    )


async def request_to_join(
    db: AsyncClient, org: dict[str, Any], user: AuthUser
) -> MembershipStatus:
    """A signed-in person asks to join. An admin approves it later."""
    existing = await get_membership(db, org["id"], user.id)
    if existing:
        return existing["status"]
    if org["status"] != "active" or not org["allow_join_requests"]:
        raise AppError(403, "This church is not taking join requests. Ask for an invitation.")

    row = {"org_id": org["id"], "profile_id": str(user.id), "status": "pending"}
    await db.table("organization_members").insert(row).execute()
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=user.id,
        action="member.requested",
        target_type="profile",
        target_id=user.id,
    )
    return "pending"


async def decide_request(
    db: AsyncClient, org_id: UUID, actor: AuthUser, target_id: UUID, *, approve: bool
) -> None:
    """Approves or declines a pending join request."""
    target = await _require(db, org_id, target_id)
    if target["status"] != "pending":
        raise AppError(409, "There is no pending request from this person")

    scoped = _scope(db, org_id, target_id)
    if approve:
        await entitlements.require_member_room(db, org_id)
        await scoped(db.table("organization_members").update({"status": "active"})).execute()
    else:
        await scoped(db.table("organization_members").delete()).execute()
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor.id,
        action="member.approved" if approve else "member.declined",
        target_type="profile",
        target_id=target_id,
    )
