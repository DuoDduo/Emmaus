"""Invitation links.

Emmaus emails the invited person a link, in the church's own style, and the admin
also gets the link to send however the church communicates (WhatsApp, the church
notice sheet). Only a SHA-256 hash of the token is stored, so a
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
from app.services import (
    audit,
    church_messages,
    email_outbox,
    email_templates,
    entitlements,
    members,
)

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
    emailed = await _email_invitation(db, org_id, actor, created, link)
    return InvitationCreated.model_validate(
        {**created, "state": "open", "link": link, "emailed": emailed}
    )


ROLE_NAMES = {"member": "member", "leader": "leader", "pastor": "pastor", "admin": "admin"}


async def _email_invitation(
    db: AsyncClient, org_id: UUID, actor: AuthUser, invitation: dict[str, Any], link: str
) -> bool:
    """Queues the invitation email. Returns False if the church could not be read."""
    org_rows = await (
        db.table("organizations").select("id, name").eq("id", str(org_id)).limit(1).execute()
    )
    if not org_rows.data:
        return False
    org = await church_messages.with_style(db, org_rows.data[0])
    messages = org["_messages"]
    inviter = await (
        db.table("profiles").select("display_name").eq("id", str(actor.id)).limit(1).execute()
    )
    inviter_name = (inviter.data[0].get("display_name") if inviter.data else None) or "Someone"
    values = {"name": "friend", "church": org["name"]}
    role = ROLE_NAMES.get(invitation["role"], invitation["role"])
    html, text = email_templates.render(
        church=org["name"],
        heading=f"You are invited to {org['name']}",
        lines=[
            f"{inviter_name} invited you to join {org['name']} on Emmaus as a {role}.",
            "Open the link to accept. New to Emmaus? You can create your account there: "
            "use this email address.",
            f"The link works for {INVITATION_TTL_DAYS} days.",
        ],
        button="Accept the invitation",
        url=link,
        brand_color=org.get("brand_color"),
        logo_url=org.get("logo_url"),
        greeting=church_messages.fill(messages.greeting, values) if messages.greeting else None,
        signature=(
            church_messages.fill(messages.signature, values) if messages.signature else None
        ),
    )
    await email_outbox.enqueue(
        db,
        to_email=invitation["email"],
        subject=f"You are invited to join {org['name']} on Emmaus",
        html=html,
        text=text,
        kind="invitation",
        idempotency_key=f"invitation:{invitation['id']}",
        org_id=org_id,
        from_name=messages.sender_name,
        reply_to=messages.reply_to,
    )
    return True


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
    if existing and existing["status"] == "suspended":
        raise AppError(403, "You cannot join this church. Please speak to one of its leaders.")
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
