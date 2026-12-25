"""Churches: register one, read its public page, manage its profile and setup."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response

from app.api.deps import (
    R2,
    AppSettings,
    CurrentUser,
    Db,
    OrgAdmin,
    OrgMember,
    OrgOwner,
    OrgPastor,
    Payments,
    get_current_user,
)
from app.schemas.audit import AuditEntry
from app.schemas.lifecycle import ChurchClose, OwnershipTransfer
from app.schemas.messages import MessageSettings
from app.schemas.organization import (
    ChurchSearchResult,
    Onboarding,
    Organization,
    OrganizationView,
    OrgCreate,
    OrgUpdate,
    PublicOrganization,
    SlugCheck,
)
from app.services import audit, church_messages, lifecycle, logos, organizations

public_router = APIRouter(tags=["Public"])
router = APIRouter(prefix="/orgs", tags=["Churches"], dependencies=[Depends(get_current_user)])


@public_router.get("/public/orgs", response_model=list[ChurchSearchResult])
async def search_churches(db: Db, q: Annotated[str, Query(max_length=80)] = ""):
    """Find a church to join by its name. No sign-in needed. Only churches with a
    public page are listed; at least two letters are needed."""
    return await organizations.search_public(db, q)


@public_router.get("/public/orgs/{slug}", response_model=PublicOrganization)
async def get_public_church(slug: str, db: Db):
    """A church's public page. No sign-in needed. Private churches are not found."""
    return await organizations.get_public(db, slug)


@public_router.get("/public/logos/{org_id}/{name}", response_class=Response)
async def get_logo(org_id: UUID, name: str, r2: R2, settings: AppSettings):
    """A church's uploaded logo. Its address changes with every upload, so it is kept for good."""
    data, content_type = await logos.read(r2, settings, org_id, name)
    return Response(
        data,
        media_type=content_type,
        headers={
            "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/check-slug", response_model=SlugCheck)
async def check_slug(_user: CurrentUser, db: Db, slug: Annotated[str, Query(max_length=60)]):
    """Is this church address free? Used while registering."""
    return await organizations.check_slug(db, slug.lower())


@router.post("", response_model=Organization, status_code=201)
async def register_church(body: OrgCreate, user: CurrentUser, db: Db, settings: AppSettings):
    """Apply to bring a church to Emmaus. The caller becomes its owner, on the free plan;
    the church opens once Emmaus staff approve it (staff's own churches open at once)."""
    return await organizations.create(db, settings, user, body)


@router.get("/{org_slug}", response_model=OrganizationView)
async def get_church(ctx: OrgMember):
    return OrganizationView.model_validate({**ctx.org, "my_role": ctx.role})


@router.patch("/{org_slug}", response_model=Organization)
async def update_church(body: OrgUpdate, ctx: OrgPastor, db: Db):
    """Change the church's profile, branding or settings (pastors and above)."""
    return await organizations.update(db, ctx.org, ctx.user.id, body)


@router.put("/{org_slug}/logo", response_model=Organization)
async def upload_logo(request: Request, ctx: OrgPastor, db: Db, r2: R2, settings: AppSettings):
    """Replace the church's logo (pastors and above). The body is the picture itself: a PNG,
    JPEG or WebP of up to 1 MB."""
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > logos.MAX_BYTES:
            break
    # Online the website and the API share one address; on a computer they do not.
    prefix = settings.api_prefix.strip().strip("/")
    base = f"{settings.web_origin.rstrip('/')}/{prefix}" if prefix else str(request.base_url)
    return await logos.upload(
        db, r2, settings, ctx.org, ctx.user.id, bytes(data), base.rstrip("/")
    )


@router.delete("/{org_slug}/logo", response_model=Organization)
async def remove_logo(ctx: OrgPastor, db: Db, r2: R2, settings: AppSettings):
    """Take the church's logo away; its first letter shows instead (pastors and above)."""
    return await logos.remove(db, r2, settings, ctx.org, ctx.user.id)


@router.get("/{org_slug}/onboarding", response_model=Onboarding)
async def get_onboarding(ctx: OrgAdmin, db: Db):
    """The setup checklist, worked out from real data (admins)."""
    return await organizations.onboarding(db, ctx.org)


@router.get("/{org_slug}/audit", response_model=list[AuditEntry])
async def get_audit_log(
    ctx: OrgAdmin,
    db: Db,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    before: datetime | None = None,
    action: Annotated[str | None, Query(max_length=80)] = None,
):
    """Actions in this church, newest first (admins). `before` pages back in time."""
    return await audit.list_entries(db, ctx.org_id, limit, before, action)


@router.get("/{org_slug}/message-settings", response_model=MessageSettings)
async def get_message_settings(ctx: OrgPastor, db: Db):
    """The church's own wording for its emails and notices (pastors and above)."""
    return await church_messages.get(db, ctx.org_id)


@router.put("/{org_slug}/message-settings", response_model=MessageSettings)
async def put_message_settings(ctx: OrgPastor, db: Db, body: MessageSettings):
    """Saves the church's wording; empty fields go back to the Emmaus default."""
    return await church_messages.update(db, ctx.org_id, ctx.user.id, body)


@router.post("/{org_slug}/transfer-ownership", status_code=204)
async def transfer_ownership(body: OwnershipTransfer, ctx: OrgOwner, db: Db) -> None:
    """Hand the church to another active member (owner). You stay on as an admin."""
    await lifecycle.transfer_ownership(db, ctx.org, ctx.user, body)


@router.post("/{org_slug}/close", status_code=204)
async def close_church(body: ChurchClose, ctx: OrgOwner, db: Db, payments: Payments) -> None:
    """Close the church (owner): members lose access and reminders stop. Data is kept."""
    await lifecycle.close_church(db, payments, ctx.org, ctx.user, body)
