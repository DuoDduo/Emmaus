"""Invitation links.

The admin gets a link to send however the church communicates (email, WhatsApp,
the church notice sheet). Only a SHA-256 hash of the token is stored, so a
database leak does not leak working links.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.config import Settings
from app.core.constants import INVITATION_TTL_DAYS, ORG_ROLE_RANK, OrgRole
from app.core.errors import AppError, not_found
from app.core.permissions import refusal_to_invite
from app.schemas.common import AuthUser
from app.schemas.invitation import (
    AcceptedInvitation,
    Invitation,
    InvitationCreate,
    InvitationCreated,
    InvitationPreview,
    InvitationState,
)
from app.schemas.organization import PublicOrganization
from app.services import audit, entitlements, members

COLUMNS = "id, org_id, email, role, created_at, expires_at, accepted_at, revoked_at"


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def mask_email(email: str) -> str:
    """'joseph@example.com' -> 'j*****@example.com', so a forwarded link reveals little."""
    name, _, domain = email.partition("@")
    return f"{name[:1]}{'*' * max(len(name) - 1, 1)}@{domain}"


def state_of(row: dict[str, Any], now: datetime | None = None) -> InvitationState:
    now = now or datetime.now(UTC)
    if row.get("accepted_at"):
        return "accepted"
    if row.get("revoked_at"):
        return "revoked"
    if datetime.fromisoformat(str(row["expires_at"])) <= now:
        return "expired"
    return "open"


def _to_invitation(row: dict[str, Any]) -> Invitation:
    return Invitation.model_validate({**row, "state": state_of(row)})


async def create(
    db: AsyncClient,
    settings: Settings,
    org_id: UUID,
    actor: AuthUser,
    actor_role: OrgRole,
    data: InvitationCreate,
) -> InvitationCreated:
    refusal = refusal_to_invite(actor_role, data.role)
    if refusal:
        raise AppError(403, refusal)

    token = secrets.token_urlsafe(32)
    row = {
        "org_id": str(org_id),
        "email": data.email.lower(),
        "role": data.role,
        "token_hash": hash_token(token),
        "invited_by": str(actor.id),
        "expires_at": (datetime.now(UTC) + timedelta(days=INVITATION_TTL_DAYS)).isoformat(),
    }
    created = (await db.table("invitations").insert(row).execute()).data[0]
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor.id,
        action="invitation.created",
        target_type="invitation",
        target_id=created["id"],
        metadata={"role": data.role},
    )
    link = f"{settings.web_origin.rstrip('/')}/invite/{token}"
    return InvitationCreated.model_validate({**created, "state": "open", "link": link})


async def list_open(db: AsyncClient, org_id: UUID) -> list[Invitation]:
    """Invitations that have not been accepted or revoked, newest first."""
    result = await (
        db.table("invitations")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .is_("accepted_at", "null")
        .is_("revoked_at", "null")
        .order("created_at", desc=True)
        .limit(200)
        .execute()
    )
    return [_to_invitation(row) for row in result.data]


async def revoke(db: AsyncClient, org_id: UUID, actor: AuthUser, invitation_id: UUID) -> None:
    result = await (
        db.table("invitations")
        .update({"revoked_at": datetime.now(UTC).isoformat()})
        .eq("id", str(invitation_id))
        .eq("org_id", str(org_id))
        .is_("accepted_at", "null")
        .execute()
    )
    if not result.data:
        raise not_found("Invitation")
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor.id,
        action="invitation.revoked",
        target_type="invitation",
        target_id=invitation_id,
    )


async def _find(db: AsyncClient, token: str) -> dict[str, Any]:
    result = await (
        db.table("invitations")
        .select(
            f"{COLUMNS}, organizations(id, slug, name, tagline, description, logo_url, "
            "brand_color, allow_join_requests, status)"
        )
        .eq("token_hash", hash_token(token))
        .limit(1)
        .execute()
    )
    row = result.data[0] if result.data else None
    if not row or (row.get("organizations") or {}).get("status") != "active":
        raise not_found("Invitation")
    return row


async def preview(db: AsyncClient, token: str) -> InvitationPreview:
    row = await _find(db, token)
    return InvitationPreview(
        church=PublicOrganization.model_validate(row["organizations"]),
        role=row["role"],
        email=mask_email(row["email"]),
        state=state_of(row),
    )


async def accept(db: AsyncClient, token: str, user: AuthUser) -> AcceptedInvitation:
    """Joins the church with the invited role. The signed-in email must match."""
    row = await _find(db, token)
    state = state_of(row)
    if state != "open":
        raise AppError(409, f"This invitation has been {state}. Ask for a new one.")
    if (user.email or "").lower() != row["email"]:
        raise AppError(
            403,
            f"This invitation is for {mask_email(row['email'])}. "
            "Sign in with that email to accept it.",
        )

    org_id = row["org_id"]
    existing = await members.get_membership(db, org_id, user.id)
    if existing and existing["status"] == "active":
        # Already a member: keep whichever role is higher.
        if ORG_ROLE_RANK[row["role"]] > ORG_ROLE_RANK[existing["role"]]:
            await (
                db.table("organization_members")
                .update({"role": row["role"]})
                .eq("org_id", org_id)
                .eq("profile_id", str(user.id))
                .execute()
            )
    else:
        await entitlements.require_member_room(db, org_id)
        membership = {
            "org_id": org_id,
            "profile_id": str(user.id),
            "role": row["role"],
            "status": "active",
        }
        await (
            db.table("organization_members")
            .upsert(membership, on_conflict="org_id,profile_id")
            .execute()
        )

    await (
        db.table("invitations")
        .update({"accepted_at": datetime.now(UTC).isoformat(), "accepted_by": str(user.id)})
        .eq("id", row["id"])
        .execute()
    )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=user.id,
        action="invitation.accepted",
        target_type="invitation",
        target_id=row["id"],
        metadata={"role": row["role"]},
    )
    return AcceptedInvitation(slug=row["organizations"]["slug"])
