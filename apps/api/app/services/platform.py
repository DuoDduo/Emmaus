"""Emmaus staff tools: churches, accounts, the whole audit log, health, providers.

Only platform admins reach these (see `PlatformAdmin` in app/api/deps.py).
Account changes are audited with org_id null (a platform action); church status
changes are logged against that church so its own admins can see them.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.core.rows import chunks
from app.schemas.platform import (
    Health,
    JobStatus,
    PlatformAuditEntry,
    PlatformChurch,
    PlatformUser,
    ProviderStatus,
)
from app.services import audit

JOBS = ("tick", "reminders", "emails")
OVERDUE_AFTER = timedelta(minutes=15)


@dataclass
class _Run:
    result: Any = field(default_factory=dict)


@asynccontextmanager
async def track_run(db: AsyncClient, job: str) -> AsyncIterator[_Run]:
    """Records a job run (start, finish, result or error) for the health page.

    Recording never breaks the job: a failed insert is ignored.
    """
    run = _Run()
    started = datetime.now(UTC)
    error: str | None = None
    try:
        yield run
    except Exception as exc:
        error = str(exc)[:500] or exc.__class__.__name__
        raise
    finally:
        row = {
            "job": job,
            "started_at": started.isoformat(),
            "finished_at": datetime.now(UTC).isoformat(),
            "ok": error is None,
            "result": run.result if isinstance(run.result, dict) else {},
            "error": error,
        }
        with suppress(Exception):
            await db.table("job_runs").insert(row).execute()


async def count(db: AsyncClient, table: str, **filters: str) -> int:
    query = db.table(table).select("*", count="exact")
    for column, value in filters.items():
        query = query.eq(column, value)
    result = await query.limit(1).execute()
    return result.count or 0


# --- Churches ------------------------------------------------------------------------------


async def list_churches(db: AsyncClient, search: str = "") -> list[PlatformChurch]:
    result = await (
        db.table("organizations")
        .select(
            "id, slug, name, status, created_at, created_by, city, country, website_url, "
            "applicant_role, application_note, review_note, requested_plan, contact_email, "
            "address, phone, denomination"
        )
        .order("created_at", desc=True)
        .limit(500)
        .execute()
    )
    needle = search.strip().lower()
    rows = [
        row
        for row in result.data
        if not needle or needle in row["name"].lower() or needle in row["slug"].lower()
    ]
    plans: dict[str, str] = {}
    for ids in chunks([row["id"] for row in rows]):
        subs = await (
            db.table("subscriptions").select("org_id, plan_id").in_("org_id", ids).execute()
        )
        plans |= {row["org_id"]: row["plan_id"] for row in subs.data}
    applicant_ids = sorted({row["created_by"] for row in rows if row.get("created_by")})
    applicants: dict[str, dict[str, Any]] = {}
    if applicant_ids:
        people = (
            await db.table("profiles")
            .select("id, display_name, email")
            .in_("id", applicant_ids)
            .execute()
        )
        applicants = {str(person["id"]): person for person in people.data}
    churches = []
    for row in rows:
        members = await count(db, "organization_members", org_id=row["id"], status="active")
        applicant = applicants.get(str(row.get("created_by")), {})
        churches.append(
            PlatformChurch.model_validate(
                {
                    **row,
                    "members": members,
                    "plan_id": plans.get(row["id"]),
                    "applicant_name": applicant.get("display_name"),
                    "applicant_email": applicant.get("email"),
                }
            )
        )
    # Applications waiting for review come first.
    return sorted(churches, key=lambda church: church.status != "pending")


async def set_church_status(
    db: AsyncClient, org_id: UUID, status: str, reason: str, actor_id: UUID
) -> PlatformChurch:
    """Suspended or deactivated churches are refused by every church route. Applications
    are approved or declined instead, so the applicant is told."""
    current = await db.table("organizations").select("status").eq("id", str(org_id)).execute()
    if not current.data:
        raise not_found("Church")
    if current.data[0]["status"] in ("pending", "declined"):
        raise AppError(409, "Approve or decline this application instead")
    result = await (
        db.table("organizations").update({"status": status}).eq("id", str(org_id)).execute()
    )
    if not result.data:
        raise not_found("Church")
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action=f"platform.church_{status}",
        target_type="organization",
        target_id=org_id,
        metadata={"reason": reason},
    )
    members = await count(db, "organization_members", org_id=str(org_id), status="active")
    return PlatformChurch.model_validate({**result.data[0], "members": members})


# --- Accounts ------------------------------------------------------------------------------


async def _staff(db: AsyncClient) -> set[str]:
    result = await db.table("platform_admins").select("profile_id").execute()
    return {row["profile_id"] for row in result.data}


async def list_users(db: AsyncClient, search: str = "") -> list[PlatformUser]:
    result = await (
        db.table("profiles")
        .select(
            "id, display_name, email, created_at, suspended_at, suspended_reason, "
            "deletion_requested_at"
        )
        .order("created_at", desc=True)
        .limit(500)
        .execute()
    )
    needle = search.strip().lower()
    rows = [
        row
        for row in result.data
        if not needle
        or needle in row["display_name"].lower()
        or needle in (row.get("email") or "").lower()
    ][:100]
    staff = await _staff(db)
    users = []
    for row in rows:
        churches = await count(db, "organization_members", profile_id=row["id"])
        users.append(
            PlatformUser.model_validate(
                {**row, "churches": churches, "is_platform_admin": row["id"] in staff}
            )
        )
    return users


async def set_user_suspended(
    db: AsyncClient, profile_id: UUID, suspended: bool, reason: str | None, actor_id: UUID
) -> PlatformUser:
    """A suspended account is refused by every API route (see get_current_user)."""
    if profile_id == actor_id:
        raise AppError(409, "You cannot suspend your own account")
    if suspended and str(profile_id) in await _staff(db):
        raise AppError(409, "Remove this person from the staff list before suspending them")
    if suspended and not reason:
        raise AppError(422, "Give a reason for the suspension")
    changes = {
        "suspended_at": datetime.now(UTC).isoformat() if suspended else None,
        "suspended_reason": reason if suspended else None,
    }
    result = await db.table("profiles").update(changes).eq("id", str(profile_id)).execute()
    if not result.data:
        raise not_found("Account")
    await audit.record(
        db,
        org_id=None,
        actor_id=actor_id,
        action="platform.user_suspended" if suspended else "platform.user_reactivated",
        target_type="profile",
        target_id=profile_id,
        metadata={"reason": reason} if reason else {},
    )
    return PlatformUser.model_validate(result.data[0])


# --- Audit, health, providers --------------------------------------------------------------


async def list_audit(
    db: AsyncClient,
    org_id: UUID | None = None,
    limit: int = 200,
    before: datetime | None = None,
    action: str | None = None,
) -> list[PlatformAuditEntry]:
    query = db.table("audit_logs").select(
        "id, org_id, actor_id, action, target_type, target_id, metadata, created_at"
    )
    if org_id:
        query = query.eq("org_id", str(org_id))
    if before:
        query = query.lt("created_at", before.isoformat())
    if action and action.strip():
        query = query.ilike("action", audit.action_pattern(action))
    result = await query.order("created_at", desc=True).limit(limit).execute()
    return [PlatformAuditEntry.model_validate(row) for row in result.data]


async def _last_run(db: AsyncClient, job: str) -> JobStatus:
    last = await (
        db.table("job_runs")
        .select("started_at, ok, result, error")
        .eq("job", job)
        .order("started_at", desc=True)
        .limit(1)
        .execute()
    )
    if not last.data:
        return JobStatus(job=job, last_run_at=None, ok=None)
    row = last.data[0]
    return JobStatus(
        job=job,
        last_run_at=row["started_at"],
        ok=row["ok"],
        result=row.get("result"),
        error=row.get("error"),
    )


async def health(db: AsyncClient, now: datetime | None = None) -> Health:
    """Live numbers from the database. A failed query reports the database as down."""
    now = now or datetime.now(UTC)
    try:
        await db.table("organizations").select("id").limit(1).execute()
    except Exception:
        return Health(
            database=False,
            checked_at=now,
            emails_queued=0,
            emails_failed=0,
            reminders_overdue=0,
            jobs=[],
        )
    overdue = await (
        db.table("reminders")
        .select("id", count="exact")
        .is_("sent_at", "null")
        .is_("cancelled_at", "null")
        .lt("remind_at", (now - OVERDUE_AFTER).isoformat())
        .limit(1)
        .execute()
    )
    return Health(
        database=True,
        checked_at=now,
        emails_queued=await count(db, "email_outbox", status="queued"),
        emails_failed=await count(db, "email_outbox", status="failed"),
        reminders_overdue=overdue.count or 0,
        jobs=[await _last_run(db, job) for job in JOBS],
    )


def providers(settings: Settings) -> list[ProviderStatus]:
    """Which services are switched on. Only booleans and public ids, never secrets."""
    email_note = (
        f"Sending as {settings.email_from_address}"
        if settings.email_enabled
        else "Emails are written to the log, not sent"
    )
    return [
        ProviderStatus(
            name="Supabase",
            configured=bool(settings.supabase_url and settings.supabase_service_role_key),
            note="Database and sign-in",
        ),
        ProviderStatus(
            name="LiveKit",
            configured=bool(settings.livekit_api_key and settings.livekit_api_secret),
            note="Live rooms",
        ),
        ProviderStatus(
            name="Cloudflare R2",
            configured=settings.recordings_enabled,
            note="Recordings",
        ),
        ProviderStatus(name="Brevo", configured=settings.email_enabled, note=email_note),
        ProviderStatus(
            name="API.Bible",
            configured=settings.bible_enabled,
            note=f"Bible id {settings.api_bible_bible_id}",
        ),
        ProviderStatus(
            name="Paystack",
            configured=bool(settings.paystack_secret_key),
            note="Card and bank payments",
        ),
        ProviderStatus(
            name="Stripe",
            configured=bool(settings.stripe_secret_key and settings.stripe_webhook_secret),
            note=f"{len(settings.stripe_prices)} plan price(s) set",
        ),
        ProviderStatus(
            name="Cron secret",
            configured=bool(settings.cron_secret),
            note="Background jobs (reminders and emails)",
        ),
    ]
