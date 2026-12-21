"""Churches: registering, reading, updating, and the setup checklist."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.config import Settings
from app.core.constants import MAX_CHURCHES_PER_OWNER, UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.core.slugs import slug_problem
from app.schemas.common import AuthUser
from app.schemas.organization import (
    ChurchSearchResult,
    MyChurch,
    Onboarding,
    OnboardingStep,
    Organization,
    OrgCreate,
    OrgUpdate,
    PublicOrganization,
    SlugCheck,
)
from app.services import audit, church_review

COLUMNS = (
    "id, slug, name, tagline, description, welcome_message, logo_url, brand_color, "
    "timezone, country, website_url, contact_email, status, is_public, "
    "allow_join_requests, onboarding, created_at, city, address, phone, denomination"
)


async def find_by_slug(db: AsyncClient, slug: str) -> dict[str, Any] | None:
    result = await db.table("organizations").select(COLUMNS).eq("slug", slug).limit(1).execute()
    return result.data[0] if result.data else None


async def get_public(db: AsyncClient, slug: str) -> PublicOrganization:
    """A church's public page. Private and inactive churches look like they do not exist."""
    org = await find_by_slug(db, slug)
    if not org or org["status"] != "active" or not org["is_public"]:
        raise not_found("Church")
    return PublicOrganization.model_validate(org)


SEARCH_LIMIT = 20
_LIKE_SPECIALS = str.maketrans({"%": " ", "_": " ", "*": " ", ",": " ", "\\": " "})


def search_pattern(query: str) -> str | None:
    """'grace  chapel' -> '%grace%chapel%'. None when there is too little to search for.
    Wildcards typed by the person are treated as spaces."""
    words = query.translate(_LIKE_SPECIALS).split()
    if len("".join(words)) < 2:
        return None
    return "%" + "%".join(words) + "%"


async def search_public(db: AsyncClient, query: str) -> list[ChurchSearchResult]:
    """Open churches with a public page whose name matches, A to Z. Private churches
    never show: people join those by invitation."""
    pattern = search_pattern(query)
    if not pattern:
        return []
    result = await (
        db.table("organizations")
        .select(COLUMNS)
        .eq("status", "active")
        .eq("is_public", True)
        .ilike("name", pattern)
        .order("name")
        .limit(SEARCH_LIMIT)
        .execute()
    )
    return [ChurchSearchResult.model_validate(row) for row in result.data]


async def check_slug(db: AsyncClient, slug: str) -> SlugCheck:
    problem = slug_problem(slug)
    if problem:
        return SlugCheck(slug=slug, available=False, reason=problem)
    if await find_by_slug(db, slug):
        return SlugCheck(slug=slug, available=False, reason="That address is taken")
    return SlugCheck(slug=slug, available=True)


async def _owned_count(db: AsyncClient, profile_id: UUID) -> int:
    result = await (
        db.table("organization_members")
        .select("org_id", count="exact")
        .eq("profile_id", str(profile_id))
        .eq("role", "owner")
        .execute()
    )
    return result.count or 0


async def create(
    db: AsyncClient, settings: Settings, user: AuthUser, data: OrgCreate
) -> Organization:
    """An application for a church on the free plan, with the caller as owner. It waits
    for Emmaus staff to approve it; churches registered by staff open straight away."""
    problem = slug_problem(data.slug)
    if problem:
        raise AppError(422, problem)
    if await _owned_count(db, user.id) >= MAX_CHURCHES_PER_OWNER:
        raise AppError(409, f"You can own up to {MAX_CHURCHES_PER_OWNER} churches")
    staff = await church_review.is_staff(db, user.id)
    waiting = None if staff else await church_review.open_application(db, user.id)
    if waiting:
        raise AppError(
            409, f"{waiting['name']} is still waiting for review. We will email you soon."
        )

    plan = await (
        db.table("plans").select("id").eq("id", data.plan_id).eq("is_public", True).execute()
    )
    if not plan.data:
        raise AppError(422, "Choose one of the plans on the pricing page")

    row = {
        **data.model_dump(mode="json", exclude={"plan_id"}),
        "requested_plan": data.plan_id,
        "created_by": str(user.id),
        "status": "active" if staff else "pending",
    }
    try:
        org = (await db.table("organizations").insert(row).execute()).data[0]
    except APIError as exc:
        if exc.code == UNIQUE_VIOLATION:
            raise AppError(409, "That address is taken. Try another.") from exc
        raise

    owner = {"org_id": org["id"], "profile_id": str(user.id), "role": "owner"}
    try:
        await db.table("organization_members").insert(owner).execute()
        await db.table("subscriptions").insert({"org_id": org["id"], "plan_id": "free"}).execute()
    except APIError:
        # No transactions through the client: undo the church so no orphan is left.
        await db.table("organizations").delete().eq("id", org["id"]).execute()
        raise

    await audit.record(
        db,
        org_id=org["id"],
        actor_id=user.id,
        action="church.created" if staff else "church.applied",
        target_type="organization",
        target_id=org["id"],
    )
    if not staff:
        await church_review.tell_staff(db, settings, org)
    return Organization.model_validate(org)


# Fields whose change counts as finishing a setup step.
_STEP_FIELDS = {
    "profile": {"tagline", "description", "contact_email", "website_url"},
    "branding": {"logo_url", "brand_color", "welcome_message"},
}


async def update(
    db: AsyncClient, org: dict[str, Any], actor_id: UUID, data: OrgUpdate
) -> Organization:
    changes = data.model_dump(mode="json", exclude_unset=True)
    if not changes:
        return Organization.model_validate(org)

    onboarding = dict(org.get("onboarding") or {})
    for step, fields in _STEP_FIELDS.items():
        if fields & changes.keys() and step not in onboarding:
            onboarding[step] = True
    changes["onboarding"] = onboarding
    changes["updated_at"] = datetime.now(UTC).isoformat()

    result = await db.table("organizations").update(changes).eq("id", org["id"]).execute()
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=actor_id,
        action="church.updated",
        target_type="organization",
        target_id=org["id"],
        metadata={"fields": sorted(k for k in changes if k not in {"onboarding", "updated_at"})},
    )
    return Organization.model_validate(result.data[0])


async def my_churches(db: AsyncClient, profile_id: UUID) -> list[MyChurch]:
    """Active churches the person belongs to (or has asked to join), by name. Owners
    also see their applications: waiting for review, or declined with the reason."""
    result = await (
        db.table("organization_members")
        .select(
            "role, status, "
            "organizations(id, slug, name, logo_url, brand_color, status, review_note)"
        )
        .eq("profile_id", str(profile_id))
        .execute()
    )
    churches = []
    for row in result.data:
        org = row.get("organizations") or {}
        applying = org.get("status") in ("pending", "declined") and row["role"] == "owner"
        if (org.get("status") != "active" and not applying) or row["status"] == "suspended":
            continue
        churches.append(
            MyChurch.model_validate(
                {
                    **org,
                    "role": row["role"],
                    "status": row["status"],
                    "church_status": org.get("status"),
                }
            )
        )
    return sorted(churches, key=lambda church: church.name.lower())


async def _count(db: AsyncClient, table: str, org_id: str, **filters: str) -> int:
    query = db.table(table).select("org_id", count="exact").eq("org_id", org_id)
    for column, value in filters.items():
        query = query.eq(column, value)
    return (await query.execute()).count or 0


async def onboarding(db: AsyncClient, org: dict[str, Any]) -> Onboarding:
    """The setup checklist. Each step is worked out from real data, so it never lies."""
    org_id = org["id"]
    marks = org.get("onboarding") or {}
    members = await _count(db, "organization_members", org_id, status="active")
    invitations = await _count(db, "invitations", org_id)
    sessions = await _count(db, "sessions", org_id)
    leaders = members - await _count(db, "organization_members", org_id, role="member")

    steps = [
        OnboardingStep(
            key="profile",
            title="Describe your church",
            description="A tagline and a few words for visitors.",
            done=bool(marks.get("profile") or org.get("description")),
            href="admin/settings",
        ),
        OnboardingStep(
            key="branding",
            title="Add your logo and colour",
            description="So Emmaus looks like your church.",
            done=bool(marks.get("branding") or org.get("logo_url")),
            href="admin/branding",
        ),
        OnboardingStep(
            key="invite",
            title="Invite your people",
            description="Send invitation links to members and leaders.",
            done=invitations > 0 or members > 1,
            href="admin/members",
        ),
        OnboardingStep(
            key="leaders",
            title="Choose your leaders",
            description="Leaders can plan sessions, run quizzes and record.",
            done=leaders > 1,
            href="admin/members",
        ),
        OnboardingStep(
            key="first_session",
            title="Plan your first session",
            description="A Bible study, prayer meeting or service.",
            done=sessions > 0,
            href="admin/sessions/new",
        ),
    ]
    completed = sum(step.done for step in steps)
    return Onboarding(steps=steps, completed=completed, total=len(steps))
