from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import StringConstraints

from app.core.constants import MembershipStatus, OrgRole, OrgStatus
from app.core.slugs import SLUG_PATTERN
from app.schemas.common import ApiModel


def _text(max_length: int, min_length: int = 0) -> Any:
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length),
    ]


Slug = Annotated[str, StringConstraints(strip_whitespace=True, pattern=SLUG_PATTERN)]
HexColor = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]
CountryCode = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[^@\s]+@[^@\s]+$", max_length=254)
]
Phone = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9 ()\-]{5,40}$", max_length=40)
]
WebUrl = Annotated[str, StringConstraints(pattern=r"^https://\S+$", max_length=500)]


class PublicOrganization(ApiModel):
    """What anyone may see about a church that has a public page."""

    id: UUID
    slug: str
    name: str
    tagline: str | None
    description: str | None
    logo_url: str | None
    brand_color: str | None
    allow_join_requests: bool


class ChurchSearchResult(PublicOrganization):
    """GET /public/orgs?q=: a church someone can look for by name, with where it is,
    so two churches with the same name can be told apart."""

    city: str | None = None
    country: str | None = None
    denomination: str | None = None


class Organization(PublicOrganization):
    """A church as its members see it."""

    welcome_message: str | None
    timezone: str
    country: str | None
    website_url: str | None
    contact_email: str | None
    city: str | None = None
    address: str | None = None
    phone: str | None = None
    denomination: str | None = None
    status: OrgStatus
    is_public: bool
    created_at: datetime


class OrganizationView(Organization):
    """GET /orgs/{slug}: the church plus the caller's role in it."""

    my_role: OrgRole


class OrgCreate(ApiModel):
    """Body of POST /orgs: applying to bring a church to Emmaus. The caller becomes its
    owner; the church opens once Emmaus staff approve it."""

    name: _text(120, 2)
    slug: Slug
    timezone: _text(64, 1) = "UTC"
    country: CountryCode | None = None
    city: _text(120, 2)
    applicant_role: _text(80, 2)
    website_url: WebUrl | None = None
    application_note: _text(1000) | None = None
    description: _text(2000) | None = None
    contact_email: Email | None = None
    address: _text(240) | None = None
    phone: Phone | None = None
    denomination: _text(80) | None = None
    # The plan they would like. Every church starts on Free and upgrades from Billing.
    plan_id: Annotated[str, StringConstraints(max_length=30)] = "free"


class OrgUpdate(ApiModel):
    """Body of PATCH /orgs/{slug} (pastors and above). Only the fields sent are changed."""

    name: _text(120, 2) | None = None
    tagline: _text(160) | None = None
    description: _text(2000) | None = None
    welcome_message: _text(500) | None = None
    logo_url: WebUrl | None = None
    brand_color: HexColor | None = None
    timezone: _text(64, 1) | None = None
    country: CountryCode | None = None
    website_url: WebUrl | None = None
    contact_email: Email | None = None
    city: _text(120, 2) | None = None
    address: _text(240) | None = None
    phone: Phone | None = None
    denomination: _text(80) | None = None
    is_public: bool | None = None
    allow_join_requests: bool | None = None


class SlugCheck(ApiModel):
    slug: str
    available: bool
    reason: str | None = None


class MyChurch(ApiModel):
    """One of the caller's churches, for the church switcher."""

    id: UUID
    slug: str
    name: str
    logo_url: str | None
    brand_color: str | None
    role: OrgRole
    status: MembershipStatus
    church_status: OrgStatus = "active"
    review_note: str | None = None


class OnboardingStep(ApiModel):
    key: str
    title: str
    description: str
    done: bool
    # Path inside the church app where the step is done, e.g. "admin/branding".
    href: str


class Onboarding(ApiModel):
    steps: list[OnboardingStep]
    completed: int
    total: int
