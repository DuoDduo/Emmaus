"""Share links for sessions.

A leader copies a session's link and sends it around (WhatsApp, the notice sheet).
Whoever opens it sees the church and the session. When they accept it, they say they
are coming; if they are not a member yet, they join the church as a member first, the
way an invitation would let them in. The link is the session's `share_token`, which
only leaders are shown.
"""

import secrets
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.schemas.common import AuthUser
from app.schemas.organization import PublicOrganization
from app.schemas.session_link import (
    SessionLinkAccepted,
    SessionLinkPreview,
    SessionShareLink,
    SharedSession,
)
from app.services import audit, entitlements, members, registrations
from app.services.sessions import get_session_row

ORG_COLUMNS = (
    "id, slug, name, tagline, description, logo_url, brand_color, allow_join_requests, status"
)
SESSION_COLUMNS = (
    "id, org_id, title, kind, status, starts_at, ends_at, passage, share_token, allow_guests"
)


def new_token() -> str:
    return secrets.token_urlsafe(16)


def link_for(settings: Settings, token: str) -> str:
    return f"{settings.web_origin.rstrip('/')}/invite/session/{token}"


async def share_link(
    db: AsyncClient, settings: Settings, org_id: UUID, session_id: UUID
) -> SessionShareLink:
    """The session's link. Sessions made before links existed get a token now."""
    session = await get_session_row(db, org_id, session_id)
    token = session.get("share_token")
    if not token:
        token = new_token()
        await (
            db.table("sessions")
            .update({"share_token": token})
            .eq("org_id", str(org_id))
            .eq("id", str(session_id))
            .execute()
        )
    return SessionShareLink(url=link_for(settings, token), token=token)


async def _find(db: AsyncClient, token: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """The session and its church. Unknown tokens and closed churches are 'not found'."""
    result = await (
        db.table("sessions").select(SESSION_COLUMNS).eq("share_token", token).limit(1).execute()
    )
    if not result.data:
        raise not_found("Session")
    session = result.data[0]
    orgs = await (
        db.table("organizations")
        .select(ORG_COLUMNS)
        .eq("id", str(session["org_id"]))
        .limit(1)
        .execute()
    )
    if not orgs.data or orgs.data[0]["status"] != "active":
        raise not_found("Session")
    return session, orgs.data[0]


async def preview(db: AsyncClient, token: str) -> SessionLinkPreview:
    session, org = await _find(db, token)
    return SessionLinkPreview(
        church=PublicOrganization.model_validate(org),
        session=SharedSession.model_validate(session),
    )


async def _make_member(db: AsyncClient, org: dict[str, Any], user: AuthUser) -> bool:
    """Lets the person into the church as an active member. True if they were not one."""
    existing = await members.get_membership(db, org["id"], user.id)
    if existing and existing["status"] == "active":
        return False
    if existing and existing["status"] == "suspended":
        raise AppError(403, "You cannot join this church. Please speak to one of its leaders.")
    try:
        await entitlements.require_member_room(db, org["id"])
    except AppError as exc:
        raise AppError(
            403, "This church has no room for new members on its plan. Ask a church leader."
        ) from exc
    membership = {
        "org_id": org["id"],
        "profile_id": str(user.id),
        "role": existing["role"] if existing else "member",
        "status": "active",
    }
    await (
        db.table("organization_members")
        .upsert(membership, on_conflict="org_id,profile_id")
        .execute()
    )
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=user.id,
        action="member.joined_by_session_link",
        target_type="profile",
        target_id=user.id,
    )
    return True


async def accept(db: AsyncClient, token: str, user: AuthUser) -> SessionLinkAccepted:
    """Joins the church if needed, then takes a place in the session."""
    session, org = await _find(db, token)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer on the schedule")

    joined = await _make_member(db, org, user)
    registered, full = True, False
    try:
        await registrations.register(db, org["id"], session["id"], user.id)
    except AppError as exc:
        if exc.status_code != 409 or "full" not in exc.message:
            raise
        registered, full = False, True

    return SessionLinkAccepted(
        slug=org["slug"],
        session_id=session["id"],
        session_status=session["status"],
        starts_at=session["starts_at"],
        joined_church=joined,
        registered=registered,
        full=full,
    )
