"""Invitation links: admins create them; invited people preview and accept them."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path

from app.api.deps import AppSettings, CurrentUser, Db, OrgPastor, get_current_user
from app.schemas.invitation import (
    AcceptedInvitation,
    Invitation,
    InvitationCreate,
    InvitationCreated,
    InvitationPreview,
)
from app.services import invitations

Token = Annotated[str, Path(min_length=20, max_length=100)]

church_router = APIRouter(
    prefix="/orgs/{org_slug}/invitations",
    tags=["Invitations"],
    dependencies=[Depends(get_current_user)],
)
link_router = APIRouter(prefix="/invitations", tags=["Invitations"])


@church_router.get("", response_model=list[Invitation])
async def list_invitations(ctx: OrgPastor, db: Db):
    return await invitations.list_open(db, ctx.org_id)


@church_router.post("", response_model=InvitationCreated, status_code=201)
async def create_invitation(body: InvitationCreate, ctx: OrgPastor, db: Db, settings: AppSettings):
    """Returns the link once. Send it by email, WhatsApp or however your church talks."""
    return await invitations.create(db, settings, ctx.org_id, ctx.user, ctx.role, body)


@church_router.delete("/{invitation_id}", status_code=204)
async def revoke_invitation(invitation_id: UUID, ctx: OrgPastor, db: Db) -> None:
    await invitations.revoke(db, ctx.org_id, ctx.user, invitation_id)


@link_router.get("/{token}", response_model=InvitationPreview)
async def preview_invitation(token: Token, db: Db):
    """What the link is for. No sign-in needed; the email address is masked."""
    return await invitations.preview(db, token)


@link_router.post("/{token}/accept", response_model=AcceptedInvitation)
async def accept_invitation(token: Token, user: CurrentUser, db: Db):
    return await invitations.accept(db, token, user)
