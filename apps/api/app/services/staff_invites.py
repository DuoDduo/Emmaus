"""Email invitations to join the Emmaus staff.

An owner enters a new hire's email, role and teams. Emmaus emails them a link; they
make their Emmaus account there (or sign in, if they have one) with that same email,
press Join, and land in the staff console, which then asks them to set up two-step
sign-in. Only a SHA-256 hash of each link is stored, so a database leak does not leak
working links. Inviting the same email again withdraws the older link.
"""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.config import Settings
from app.core.constants import UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.schemas.common import AuthUser
from app.schemas.console import (
    StaffInvite,
    StaffInviteCreate,
    StaffInviteCreated,
    StaffInvitePreview,
    TeamRef,
)
from app.services import audit, email_outbox, email_templates, staff
from app.services.invitations import hash_token, mask_email, state_of

STAFF_INVITE_TTL_DAYS = 7
COLUMNS = (
    "id, email, role, title, team_ids, invited_by, created_at, expires_at, accepted_at, revoked_at"
)
ROLE_WORDS = {
    "viewer": "a viewer (you can see everything, and change nothing)",
    "agent": "an agent (you answer support requests and work on errors)",
    "admin": "an admin (you also look after churches, people and teams)",
    "owner": "an owner (you also manage the staff)",
}


async def _to_invite(db: AsyncClient, row: dict[str, Any]) -> StaffInvite:
    teams = await staff.teams_by_id(db)
    people = await staff.profiles_by_id(db, [row.get("invited_by")])
    inviter = people.get(str(row.get("invited_by")), {})
    return StaffInvite.model_validate(
        {
            **row,
            "teams": [
                TeamRef(id=t, name=teams[str(t)]["name"])
                for t in row.get("team_ids") or []
                if str(t) in teams
            ],
            "invited_by_name": inviter.get("display_name"),
            "state": state_of(row),
        }
    )


async def _staff_ids(db: AsyncClient) -> set[str]:
    result = await db.table("platform_admins").select("profile_id").execute()
    return {str(row["profile_id"]) for row in result.data}


async def create(
    db: AsyncClient, settings: Settings, actor: AuthUser, data: StaffInviteCreate
) -> StaffInviteCreated:
    email = data.email.strip().lower()
    found = await db.table("profiles").select("id").eq("email", email).limit(1).execute()
    if found.data and str(found.data[0]["id"]) in await _staff_ids(db):
        raise AppError(409, "That person is already on the staff list")
    teams = await staff.teams_by_id(db)
    if {str(t) for t in data.team_ids} - set(teams):
        raise AppError(422, "One of those teams no longer exists")

    now = datetime.now(UTC)
    # A fresh invitation replaces any older link for the same email.
    await (
        db.table("staff_invites")
        .update({"revoked_at": now.isoformat()})
        .eq("email", email)
        .is_("accepted_at", "null")
        .is_("revoked_at", "null")
        .execute()
    )
    token = secrets.token_urlsafe(32)
    row = {
        "email": email,
        "role": data.role,
        "title": data.title or None,
        "team_ids": sorted({str(t) for t in data.team_ids}),
        "token_hash": hash_token(token),
        "invited_by": str(actor.id),
        "expires_at": (now + timedelta(days=STAFF_INVITE_TTL_DAYS)).isoformat(),
    }
    created = (await db.table("staff_invites").insert(row).execute()).data[0]
    link = f"{settings.web_origin.rstrip('/')}/invite/staff/{token}"
    await _email(db, actor, created, link)
    await audit.record(
        db,
        org_id=None,
        actor_id=actor.id,
        action="staff.invited",
        target_type="staff_invite",
        target_id=created["id"],
        metadata={"role": data.role},
    )
    invite = await _to_invite(db, created)
    return StaffInviteCreated(**invite.model_dump(), link=link)


async def _email(db: AsyncClient, actor: AuthUser, invite: dict[str, Any], link: str) -> None:
    inviter = actor.display_name or "The Emmaus team"
    role = ROLE_WORDS.get(invite["role"], invite["role"])
    html, text = email_templates.render(
        church="Emmaus",
        heading="You are invited to join the Emmaus team",
        lines=[
            f"{inviter} invited you to the Emmaus staff as {role}.",
            "Open the link to accept. New to Emmaus? Create your account there with this "
            "email address. Then you set up two-step sign-in with an authenticator app on "
            "your phone, which every member of staff uses.",
            f"The link works for {STAFF_INVITE_TTL_DAYS} days.",
        ],
        button="Join the Emmaus team",
        url=link,
    )
    await email_outbox.enqueue(
        db,
        to_email=invite["email"],
        subject="You are invited to join the Emmaus team",
        html=html,
        text=text,
        kind="staff_invite",
        idempotency_key=f"staff_invite:{invite['id']}",
    )


async def list_open(db: AsyncClient) -> list[StaffInvite]:
    """Invitations not yet accepted or withdrawn, newest first (expired ones included,
    so an owner can see who never joined)."""
    result = await (
        db.table("staff_invites")
        .select(COLUMNS)
        .is_("accepted_at", "null")
        .is_("revoked_at", "null")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    return [await _to_invite(db, row) for row in result.data]


async def revoke(db: AsyncClient, actor: AuthUser, invite_id: UUID) -> None:
    result = await (
        db.table("staff_invites")
        .update({"revoked_at": datetime.now(UTC).isoformat()})
        .eq("id", str(invite_id))
        .is_("accepted_at", "null")
        .execute()
    )
    if not result.data:
        raise not_found("Invitation")
    await audit.record(
        db,
        org_id=None,
        actor_id=actor.id,
        action="staff.invite_withdrawn",
        target_type="staff_invite",
        target_id=invite_id,
    )


async def _find(db: AsyncClient, token: str) -> dict[str, Any]:
    result = await (
        db.table("staff_invites")
        .select(COLUMNS)
        .eq("token_hash", hash_token(token))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Invitation")
    return result.data[0]


async def preview(db: AsyncClient, token: str) -> StaffInvitePreview:
    row = await _find(db, token)
    people = await staff.profiles_by_id(db, [row.get("invited_by")])
    return StaffInvitePreview(
        email=mask_email(row["email"]),
        role=row["role"],
        title=row.get("title"),
        invited_by_name=people.get(str(row.get("invited_by")), {}).get("display_name"),
        state=state_of(row),
    )


async def accept(db: AsyncClient, token: str, user: AuthUser) -> None:
    """Joins the staff with the invited role and teams. The signed-in email must match."""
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

    pid = str(user.id)
    if pid not in await _staff_ids(db):
        try:
            await (
                db.table("platform_admins")
                .insert(
                    {
                        "profile_id": pid,
                        "role": row["role"],
                        "title": row.get("title"),
                        "added_by": row.get("invited_by"),
                    }
                )
                .execute()
            )
        except APIError as exc:
            if exc.code != UNIQUE_VIOLATION:  # joined twice at once: the first one counts
                raise
        teams = await staff.teams_by_id(db)
        wanted = [t for t in row.get("team_ids") or [] if str(t) in teams]
        if wanted:
            await (
                db.table("staff_team_members")
                .insert([{"team_id": str(t), "profile_id": pid} for t in wanted])
                .execute()
            )

    await (
        db.table("staff_invites")
        .update({"accepted_at": datetime.now(UTC).isoformat(), "accepted_by": pid})
        .eq("id", row["id"])
        .execute()
    )
    await audit.record(
        db,
        org_id=None,
        actor_id=user.id,
        action="staff.joined",
        target_type="staff_invite",
        target_id=row["id"],
        metadata={"role": row["role"]},
    )
