"""Emmaus staff screens: every church, every account, health and provider set-up."""

from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel

Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=200)]


class PlatformChurch(ApiModel):
    id: UUID
    slug: str
    name: str
    status: Literal["active", "suspended", "deactivated", "pending", "declined"]
    created_at: datetime
    members: int
    plan_id: str | None = None
    city: str | None = None
    country: str | None = None
    website_url: str | None = None
    applicant_role: str | None = None
    application_note: str | None = None
    review_note: str | None = None
    applicant_name: str | None = None
    applicant_email: str | None = None
    requested_plan: str | None = None
    contact_email: str | None = None
    address: str | None = None
    phone: str | None = None
    denomination: str | None = None


class ChurchDecline(ApiModel):
    reason: Reason


class ChurchStatusUpdate(ApiModel):
    status: Literal["active", "suspended", "deactivated"]
    reason: Reason


class PlatformUser(ApiModel):
    id: UUID
    display_name: str
    email: str | None = None
    created_at: datetime | None = None
    suspended_at: datetime | None = None
    suspended_reason: str | None = None
    deletion_requested_at: datetime | None = None
    churches: int = 0
    is_platform_admin: bool = False


class UserSuspension(ApiModel):
    suspended: bool
    reason: Reason | None = None


class PlatformAuditEntry(ApiModel):
    id: int
    org_id: UUID | None
    actor_id: UUID | None
    action: str
    target_type: str | None
    target_id: str | None
    metadata: dict[str, Any]
    created_at: datetime


class JobStatus(ApiModel):
    job: str
    last_run_at: datetime | None
    ok: bool | None
    result: dict[str, Any] | None = None
    error: str | None = None


class Health(ApiModel):
    """Measured now from the database; nothing here is estimated."""

    database: bool
    checked_at: datetime
    emails_queued: int
    emails_failed: int
    reminders_overdue: int
    jobs: list[JobStatus]


class ProviderStatus(ApiModel):
    """Whether each outside service is configured. Never the keys themselves."""

    name: str
    configured: bool
    note: str
