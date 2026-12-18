from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import StringConstraints

from app.core.constants import MemberRole
from app.schemas.common import ApiModel

DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class Member(ApiModel):
    """A member as the members screen shows them."""

    id: UUID
    display_name: str
    role: MemberRole
    created_at: datetime


class ProfileUpdate(ApiModel):
    """Body of PATCH /me."""

    display_name: DisplayName


class RoleUpdate(ApiModel):
    """Body of PATCH /members/{id} (admins only)."""

    role: MemberRole
