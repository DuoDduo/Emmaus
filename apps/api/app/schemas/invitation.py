from datetime import datetime
from typing import Literal
from uuid import UUID

from app.schemas.common import ApiModel
from app.schemas.organization import Email, PublicOrganization

# Owners are never invited; ownership is transferred.
InvitableRole = Literal["member", "leader", "pastor", "admin"]
InvitationState = Literal["open", "accepted", "revoked", "expired"]


class InvitationCreate(ApiModel):
    """Body of POST /orgs/{slug}/invitations (admins)."""

    email: Email
    role: InvitableRole = "member"


class Invitation(ApiModel):
    id: UUID
    email: str
    role: InvitableRole
    state: InvitationState
    created_at: datetime
    expires_at: datetime


class InvitationCreated(Invitation):
    """Returned once, when the invitation is made: the link to send.

    Only a hash of the token is stored, so the link cannot be shown again.
    """

    link: str
    # True when Emmaus also emailed the link to the invited person.
    emailed: bool = False


class InvitationPreview(ApiModel):
    """GET /invitations/{token}: what the invited person sees before accepting."""

    church: PublicOrganization
    role: InvitableRole
    email: str
    state: InvitationState


class AcceptedInvitation(ApiModel):
    slug: str
