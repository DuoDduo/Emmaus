from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel

Reason = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
ChurchName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class OwnershipTransfer(ApiModel):
    """Body of POST /orgs/{slug}/transfer-ownership. confirmName is the church's name."""

    profile_id: UUID
    confirm_name: ChurchName


class ChurchClose(ApiModel):
    """Body of POST /orgs/{slug}/close. confirmName is the church's name."""

    confirm_name: ChurchName
    reason: Reason | None = None


class DeletionRequest(ApiModel):
    reason: Reason | None = None


class DeletionStatus(ApiModel):
    requested_at: datetime | None = None
    reason: str | None = None
