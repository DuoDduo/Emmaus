"""Handing a church on, closing it, and deleting accounts.

Each step is deliberate: the owner types the church's name to confirm, every change
is audited, and an account is deleted only by Emmaus staff after the person asked.
"""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.clients.payments import PaymentProvider
from app.core.errors import AppError, not_found
from app.schemas.common import AuthUser
from app.schemas.lifecycle import ChurchClose, DeletionStatus, OwnershipTransfer
from app.services import audit, billing, entitlements


def _confirm(org: dict[str, Any], typed: str) -> None:
    if typed.strip().lower() != org["name"].strip().lower():
        raise AppError(422, "Type the church's name exactly to confirm")


async def transfer_ownership(
    db: AsyncClient, org: dict[str, Any], owner: AuthUser, data: OwnershipTransfer
) -> None:
    """The new owner must be an active member. The old owner stays on as an admin."""
    _confirm(org, data.confirm_name)
    if data.profile_id == owner.id:
        raise AppError(409, "You already own this church")
    result = await (
        db.table("organization_members")
        .select("role, status")
        .eq("org_id", str(org["id"]))
        .eq("profile_id", str(data.profile_id))
        .execute()
    )
    if not result.data or result.data[0]["status"] != "active":
        raise not_found("Member")
    if result.data[0]["role"] == "member":
        # The old owner becomes an admin, which takes one leader place.
        await entitlements.require_leader_room(db, org["id"])

    await (
        db.table("organization_members")
        .update({"role": "owner"})
        .eq("org_id", str(org["id"]))
        .eq("profile_id", str(data.profile_id))
        .execute()
    )
    await (
        db.table("organization_members")
        .update({"role": "admin"})
        .eq("org_id", str(org["id"]))
        .eq("profile_id", str(owner.id))
        .execute()
    )
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=owner.id,
        action="church.ownership_transferred",
        target_type="profile",
        target_id=data.profile_id,
        metadata={"from": str(owner.id), "to": str(data.profile_id)},
    )


async def close_church(
    db: AsyncClient,
    payments: dict[str, PaymentProvider],
    org: dict[str, Any],
    owner: AuthUser,
    data: ChurchClose,
) -> None:
    """Deactivates the church: members are shut out and reminders stop. Data is kept,
    so Emmaus staff can reopen it if the owner changes their mind. Automatic payments
    are stopped first; if that fails the church stays open and the owner is told."""
    _confirm(org, data.confirm_name)
    await billing.stop_charging(db, payments, org["id"], owner.id)
    await (
        db.table("organizations").update({"status": "deactivated"}).eq("id", str(org["id"]))
    ).execute()
    await (
        db.table("reminders")
        .update({"cancelled_at": datetime.now(UTC).isoformat()})
        .eq("org_id", str(org["id"]))
        .is_("sent_at", "null")
        .is_("cancelled_at", "null")
        .execute()
    )
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=owner.id,
        action="church.closed",
        target_type="organization",
        target_id=org["id"],
        metadata={"reason": data.reason},
    )


async def _owned_churches(db: AsyncClient, profile_id: UUID | str) -> list[str]:
    result = await (
        db.table("organization_members")
        .select("org_id, organizations(name, status)")
        .eq("profile_id", str(profile_id))
        .eq("role", "owner")
        .execute()
    )
    return [
        (row.get("organizations") or {}).get("name", "a church")
        for row in result.data
        if (row.get("organizations") or {}).get("status") != "deactivated"
    ]


async def deletion_status(db: AsyncClient, profile_id: UUID) -> DeletionStatus:
    result = await (
        db.table("profiles")
        .select("deletion_requested_at, deletion_reason")
        .eq("id", str(profile_id))
        .execute()
    )
    row = result.data[0] if result.data else {}
    return DeletionStatus(
        requested_at=row.get("deletion_requested_at"), reason=row.get("deletion_reason")
    )


async def request_deletion(db: AsyncClient, user: AuthUser, reason: str | None) -> DeletionStatus:
    owned = await _owned_churches(db, user.id)
    if owned:
        names = ", ".join(owned)
        raise AppError(409, f"Hand on or close {names} first: a church needs an owner")
    now = datetime.now(UTC).isoformat()
    await (
        db.table("profiles")
        .update({"deletion_requested_at": now, "deletion_reason": reason})
        .eq("id", str(user.id))
        .execute()
    )
    await audit.record(
        db,
        org_id=None,
        actor_id=user.id,
        action="account.deletion_requested",
        target_type="profile",
        target_id=user.id,
    )
    return await deletion_status(db, user.id)


async def cancel_deletion(db: AsyncClient, user: AuthUser) -> DeletionStatus:
    await (
        db.table("profiles")
        .update({"deletion_requested_at": None, "deletion_reason": None})
        .eq("id", str(user.id))
        .execute()
    )
    return await deletion_status(db, user.id)


async def _hand_on_sessions(db: AsyncClient, profile_id: UUID) -> None:
    """sessions.host_id must point at someone, so their sessions pass to each church's
    owner before the profile is deleted."""
    hosted = await (
        db.table("sessions").select("id, org_id").eq("host_id", str(profile_id)).execute()
    )
    owners: dict[str, str] = {}
    for session in hosted.data:
        org_id = str(session["org_id"])
        if org_id not in owners:
            owner = await (
                db.table("organization_members")
                .select("profile_id")
                .eq("org_id", org_id)
                .eq("role", "owner")
                .limit(1)
                .execute()
            )
            if not owner.data:
                raise AppError(409, "A church they hosted sessions for has no owner")
            owners[org_id] = str(owner.data[0]["profile_id"])
        await (
            db.table("sessions")
            .update({"host_id": owners[org_id]})
            .eq("id", str(session["id"]))
            .execute()
        )


async def delete_account(db: AsyncClient, staff: AuthUser, profile_id: UUID) -> None:
    """Staff only, and only for someone who asked. Deletes the sign-in account; the
    profile and everything that belongs to it go with it (database cascades)."""
    if profile_id == staff.id:
        raise AppError(409, "You cannot delete your own account here")
    status = await deletion_status(db, profile_id)
    if status.requested_at is None:
        raise AppError(409, "This person has not asked for their account to be deleted")
    if await _owned_churches(db, profile_id):
        raise AppError(409, "This person still owns a church")
    staff_rows = await (
        db.table("platform_admins").select("profile_id").eq("profile_id", str(profile_id))
    ).execute()
    if staff_rows.data:
        raise AppError(409, "Remove them from Emmaus staff first")
    await _hand_on_sessions(db, profile_id)
    try:
        await db.auth.admin.delete_user(str(profile_id))
    except Exception as exc:
        raise AppError(502, "The account could not be deleted. Try again.") from exc
    await audit.record(
        db,
        org_id=None,
        actor_id=staff.id,
        action="platform.account_deleted",
        target_type="profile",
        target_id=profile_id,
    )
