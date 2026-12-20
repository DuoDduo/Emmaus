from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import StringConstraints

from app.core.constants import MembershipStatus, OrgRole
from app.schemas.common import ApiModel
from app.schemas.organization import MyChurch

DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class Me(ApiModel):
    """GET /me: who is signed in, and the churches they belong to."""

    id: UUID
    display_name: str
    email: str | None
    is_platform_admin: bool
    churches: list[MyChurch]


class ProfileUpdate(ApiModel):
    """Body of PATCH /me."""

    display_name: DisplayName


class Member(ApiModel):
    """A person in a church's directory.

    `email` is filled in only for pastors and above (see services/members.py).
    """

    id: UUID
    display_name: str
    role: OrgRole
    status: MembershipStatus
    joined_at: datetime
    email: str | None = None


class RoleUpdate(ApiModel):
    """Body of PATCH /orgs/{slug}/members/{id} (admins)."""

    role: OrgRole
