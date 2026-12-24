"""Shared FastAPI dependencies: clients, settings, the signed-in person and church context.

Routes ask for what they need with the Annotated aliases at the bottom, e.g.

    async def handler(ctx: OrgLeader, db: Db): ...

Every church route lives under /orgs/{org_slug}/ and takes one of the Org* aliases.
That is the single place where church membership and roles are checked, so no
route can forget to check them or trust a church id sent by the browser.
"""

import base64
import binascii
import hmac
import json
from dataclasses import dataclass
from typing import Annotated, Any

from fastapi import Depends, Header, Path, Request
from livekit import api
from supabase import AsyncClient

from app.clients.bible import BibleProvider, create_bible_provider
from app.clients.email import EmailProvider, create_email_provider
from app.clients.payments import PaymentProvider, create_payment_providers
from app.clients.push import PushProvider, create_push_provider
from app.core.config import Settings, get_settings
from app.core.constants import OrgRole
from app.core.errors import AppError, not_found
from app.core.permissions import has_role
from app.schemas.common import AuthUser
from app.services import organizations

# Clients are created once at start-up (see app/main.py) and kept on app.state.


def get_db(request: Request) -> AsyncClient:
    return request.app.state.db


def get_livekit(request: Request) -> api.LiveKitAPI:
    return request.app.state.livekit


def get_r2(request: Request) -> Any:
    return request.app.state.r2


# The website signs the person out on this device when it sees this code (their sign-in
# was ended elsewhere or has expired), instead of showing them as still signed in.
SIGNED_OUT = "signed_out"


async def get_current_user(
    request: Request, authorization: Annotated[str | None, Header()] = None
) -> AuthUser:
    """Checks the Supabase access token in `Authorization: Bearer <token>`
    and loads the person's profile."""
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not token:
        raise AppError(401, "Please sign in to continue")

    db = get_db(request)
    try:
        auth = await db.auth.get_user(token)
    except Exception as exc:
        raise AppError(401, "Your sign-in has expired", SIGNED_OUT) from exc
    if auth is None or auth.user is None:
        raise AppError(401, "Your sign-in has expired", SIGNED_OUT)

    result = await (
        db.table("profiles")
        .select("id, display_name, email, suspended_at")
        .eq("id", auth.user.id)
        .execute()
    )
    if not result.data:
        raise AppError(403, "No profile found for this account")
    if result.data[0].get("suspended_at"):
        raise AppError(403, "This account is suspended. Contact Emmaus support.")
    user = AuthUser.model_validate({**result.data[0], "aal": assurance_level(token)})
    request.state.profile_id = user.id  # so an unexpected error can say whose request it was
    return user


def assurance_level(token: str) -> str:
    """The `aal` claim of a Supabase access token: "aal2" once a two-step code was entered.

    Read only after Supabase has accepted the token (get_user above), so it can be trusted.
    """
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError, binascii.Error):
        return "aal1"
    return claims.get("aal") if claims.get("aal") in ("aal1", "aal2") else "aal1"


CurrentUser = Annotated[AuthUser, Depends(get_current_user)]
Db = Annotated[AsyncClient, Depends(get_db)]


@dataclass(frozen=True)
class OrgContext:
    """The church named in the URL, the signed-in person, and their role there."""

    org: dict[str, Any]
    user: AuthUser
    role: OrgRole

    @property
    def org_id(self) -> Any:
        return self.org["id"]

    def at_least(self, minimum: OrgRole) -> bool:
        return has_role(self.role, minimum)


async def get_org_context(
    user: CurrentUser,
    db: Db,
    org_slug: Annotated[str, Path(max_length=40)],
) -> OrgContext:
    """Loads the church and checks the caller is an active member of it."""
    org = await organizations.find_by_slug(db, org_slug)
    if not org:
        raise not_found("Church")

    result = await (
        db.table("organization_members")
        .select("role, status")
        .eq("org_id", org["id"])
        .eq("profile_id", str(user.id))
        .limit(1)
        .execute()
    )
    membership = result.data[0] if result.data else None
    if not membership:
        raise AppError(403, "You are not a member of this church")
    if membership["status"] == "pending":
        raise AppError(403, "Your request to join is waiting for approval")
    if membership["status"] != "active":
        raise AppError(403, "Your membership of this church is suspended")
    if org["status"] == "pending":
        raise AppError(403, "This church is waiting for review by Emmaus")
    if org["status"] == "declined":
        raise AppError(403, "This church's application was not approved")
    if org["status"] != "active":
        raise AppError(403, "This church is not active right now")
    return OrgContext(org=org, user=user, role=membership["role"])


def require_org_role(minimum: OrgRole):
    """A dependency that lets the request through for `minimum` role or above."""

    async def check(ctx: Annotated[OrgContext, Depends(get_org_context)]) -> OrgContext:
        if not ctx.at_least(minimum):
            raise AppError(403, f"Only a church {minimum} or above can do this")
        return ctx

    return check


# Emmaus staff roles, lowest first. Viewers read; agents also answer support and work
# errors; admins also act on churches and accounts and run teams; owners also manage staff.
STAFF_ROLES = ("viewer", "agent", "admin", "owner")


@dataclass
class StaffContext:
    """A member of Emmaus staff and their role in the console."""

    user: AuthUser
    role: str

    @property
    def id(self) -> Any:
        return self.user.id

    def at_least(self, minimum: str) -> bool:
        return STAFF_ROLES.index(self.role) >= STAFF_ROLES.index(minimum)


TWO_STEP_REQUIRED = "two_step_required"


async def get_staff_signed_in(user: CurrentUser, db: Db) -> StaffContext:
    """Emmaus staff, whether or not they have entered their two-step code yet. Only the
    console's own "who am I" route uses this, so it can ask for the code."""
    result = await (
        db.table("platform_admins")
        .select("profile_id, role")
        .eq("profile_id", str(user.id))
        .execute()
    )
    if not result.data:
        raise AppError(403, "This area is for Emmaus platform staff")
    role = result.data[0].get("role") or "owner"
    return StaffContext(user=user, role=role if role in STAFF_ROLES else "viewer")


async def get_staff(
    staff: Annotated[StaffContext, Depends(get_staff_signed_in)],
) -> StaffContext:
    """Emmaus staff only, and only after two-step sign-in. The list is kept in
    platform_admins; owners manage it from the staff console (the first owner is added
    with SQL)."""
    if staff.user.aal != "aal2":
        raise AppError(
            403,
            "Staff need two-step sign-in. Enter the code from your authenticator app.",
            code=TWO_STEP_REQUIRED,
        )
    return staff


async def require_platform_admin(staff: Annotated[StaffContext, Depends(get_staff)]) -> AuthUser:
    """Any member of Emmaus staff (read access), as the signed-in person."""
    return staff.user


def require_staff(minimum: str):
    """A dependency that lets Emmaus staff with `minimum` role or above through."""

    async def check(staff: Annotated[StaffContext, Depends(get_staff)]) -> StaffContext:
        if not staff.at_least(minimum):
            raise AppError(403, f"Only Emmaus staff with the {minimum} role or above can do this")
        return staff

    return check


def get_email_provider(request: Request) -> EmailProvider:
    provider = getattr(request.app.state, "email", None)
    return provider or create_email_provider(get_settings())


def get_push_provider(request: Request) -> PushProvider:
    provider = getattr(request.app.state, "push", None)
    return provider or create_push_provider(get_settings())


def get_bible_provider(request: Request) -> BibleProvider:
    provider = getattr(request.app.state, "bible", None)
    return provider or create_bible_provider(get_settings())


def get_payment_providers(request: Request) -> dict[str, PaymentProvider]:
    providers = getattr(request.app.state, "payments", None)
    return providers if providers is not None else create_payment_providers(get_settings())


async def require_cron(
    settings: Annotated[Settings, Depends(get_settings)],
    authorization: Annotated[str | None, Header()] = None,
) -> None:
    """Jobs run only with `Authorization: Bearer <CRON_SECRET>` (what Vercel Cron sends)."""
    if not settings.cron_secret:
        raise AppError(503, "Background jobs are not set up: CRON_SECRET is missing")
    given = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(given.encode(), settings.cron_secret.encode()):
        raise AppError(401, "Invalid job secret")


Email = Annotated[EmailProvider, Depends(get_email_provider)]
Push = Annotated[PushProvider, Depends(get_push_provider)]
Bible = Annotated[BibleProvider, Depends(get_bible_provider)]
Payments = Annotated[dict[str, PaymentProvider], Depends(get_payment_providers)]
LiveKit = Annotated[api.LiveKitAPI, Depends(get_livekit)]
R2 = Annotated[Any, Depends(get_r2)]
AppSettings = Annotated[Settings, Depends(get_settings)]

OrgMember = Annotated[OrgContext, Depends(get_org_context)]
OrgLeader = Annotated[OrgContext, Depends(require_org_role("leader"))]
OrgPastor = Annotated[OrgContext, Depends(require_org_role("pastor"))]
OrgAdmin = Annotated[OrgContext, Depends(require_org_role("admin"))]
OrgOwner = Annotated[OrgContext, Depends(require_org_role("owner"))]
PlatformAdmin = Annotated[AuthUser, Depends(require_platform_admin)]
StaffSignedIn = Annotated[StaffContext, Depends(get_staff_signed_in)]
StaffViewer = Annotated[StaffContext, Depends(require_staff("viewer"))]
StaffAgent = Annotated[StaffContext, Depends(require_staff("agent"))]
StaffAdmin = Annotated[StaffContext, Depends(require_staff("admin"))]
StaffOwner = Annotated[StaffContext, Depends(require_staff("owner"))]
