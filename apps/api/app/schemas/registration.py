from datetime import datetime
from uuid import UUID

from app.schemas.common import ApiModel


class RegistrationStatus(ApiModel):
    """Places for one session, and whether the person asking has one."""

    capacity: int | None
    registered_count: int
    registered: bool
    full: bool


class Registrant(ApiModel):
    profile_id: UUID
    display_name: str
    registered_at: datetime
