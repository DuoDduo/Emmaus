from datetime import datetime
from typing import Any
from uuid import UUID

from app.schemas.common import ApiModel


class AuditEntry(ApiModel):
    """One line of a church's audit log."""

    id: int
    action: str
    actor_id: UUID | None
    actor_name: str | None
    target_type: str | None
    target_id: str | None
    metadata: dict[str, Any]
    created_at: datetime
