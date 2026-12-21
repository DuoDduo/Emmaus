"""Church applications: a new church waits as 'pending' until Emmaus staff approve or
decline it. The applicant and staff are told by email (through the outbox)."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.services import audit, email_outbox, email_templates

REVIEW_COLUMNS = (
    "id, slug, name, status, created_at, created_by, city, country, website_url, "
    "applicant_role, application_note, review_note, requested_plan, contact_email, "
    "address, phone, denomination"
)


async def is_staff(db: AsyncClient, profile_id: UUID | str) -> bool:
    result = await (
        db.table("platform_admins")
        .select("profile_id")
        .eq("profile_id", str(profile_id))
        .execute()
    )
    return bool(result.data)


async def open_application(db: AsyncClient, profile_id: UUID | str) -> dict[str, Any] | None:
    """The person's church still waiting for review, if any."""
    result = await (
        db.table("organizations")
        .select("id, name")
        .eq("created_by", str(profile_id))
        .eq("status", "pending")
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _profile(db: AsyncClient, profile_id: str | None) -> dict[str, Any] | None:
    if not profile_id:
        return None
    result = await (
        db.table("profiles").select("id, display_name, email").eq("id", profile_id).execute()
    )
    return result.data[0] if result.data else None


async def tell_staff(db: AsyncClient, settings: Settings, org: dict[str, Any]) -> None:
    """One email to each staff member: a new church is waiting for review."""
    staff = await db.table("platform_admins").select("profile_id").execute()
    ids = [row["profile_id"] for row in staff.data]
    if not ids:
        return
    people = await db.table("profiles").select("id, email").in_("id", ids).execute()
    html, text = email_templates.render(
        church="Emmaus",
        heading=f"{org['name']} applied to join Emmaus",
        lines=["A new church is waiting for your review."],
        button="Review applications",
        url=f"{settings.web_origin.rstrip('/')}/platform",
    )
    for person in people.data:
        if not person.get("email"):
            continue
        await email_outbox.enqueue(
            db,
            to_email=person["email"],
            subject=f"New church application: {org['name']}",
            html=html,
            text=text,
            kind="church_application",
            idempotency_key=f"church-applied:{org['id']}:{person['id']}",
            profile_id=person["id"],
        )


async def _pending(db: AsyncClient, org_id: UUID) -> dict[str, Any]:
    result = await (
        db.table("organizations").select(REVIEW_COLUMNS).eq("id", str(org_id)).limit(1).execute()
    )
    org = result.data[0] if result.data else None
    if not org:
        raise not_found("Church")
    if org["status"] != "pending":
        raise AppError(409, "This church is not waiting for review")
    return org


async def _tell_applicant(
    db: AsyncClient, org: dict[str, Any], kind: str, subject: str, html: str, text: str
) -> None:
    applicant = await _profile(db, org.get("created_by"))
    if not applicant or not applicant.get("email"):
        return
    await email_outbox.enqueue(
        db,
        to_email=applicant["email"],
        to_name=applicant.get("display_name"),
        subject=subject,
        html=html,
        text=text,
        kind=kind,
        idempotency_key=f"{kind}:{org['id']}",
        org_id=org["id"],
        profile_id=applicant["id"],
    )


async def approve(
    db: AsyncClient, settings: Settings, org_id: UUID, staff_id: UUID
) -> dict[str, Any]:
    org = await _pending(db, org_id)
    changes = {
        "status": "active",
        "review_note": None,
        "reviewed_at": datetime.now(UTC).isoformat(),
        "reviewed_by": str(staff_id),
    }
    updated = (
        await db.table("organizations").update(changes).eq("id", str(org_id)).execute()
    ).data[0]
    await audit.record(
        db,
        org_id=org_id,
        actor_id=staff_id,
        action="platform.church_approved",
        target_type="organization",
        target_id=org_id,
    )
    lines = [
        f"{org['name']} has been approved.",
        "You can now set it up, invite your leaders and plan your first session.",
    ]
    chosen = org.get("requested_plan")
    if chosen and chosen != "free":
        plan = await db.table("plans").select("name").eq("id", chosen).execute()
        name = plan.data[0]["name"] if plan.data else chosen.title()
        lines.append(
            f"You chose the {name} plan. Your church starts on Free: upgrade to {name} "
            "from Manage > Billing whenever you are ready."
        )
    html, text = email_templates.render(
        church=org["name"],
        heading="Your church is open on Emmaus",
        lines=lines,
        button="Open your church",
        url=f"{settings.web_origin.rstrip('/')}/c/{org['slug']}/admin",
    )
    await _tell_applicant(db, org, "church_approved", f"{org['name']} is approved", html, text)
    if org.get("created_by"):
        # Shown in the bell inside the church as well, so the news is there on next sign-in.
        await (
            db.table("notifications")
            .insert(
                {
                    "org_id": str(org_id),
                    "profile_id": org["created_by"],
                    "kind": "church.approved",
                    "title": f"{org['name']} is approved",
                    "body": (
                        "You can now set it up, invite your leaders and plan your first session."
                    ),
                    "link": f"/c/{org['slug']}/admin",
                }
            )
            .execute()
        )
    return {**org, **updated}


async def decline(
    db: AsyncClient, settings: Settings, org_id: UUID, staff_id: UUID, reason: str
) -> dict[str, Any]:
    org = await _pending(db, org_id)
    changes = {
        "status": "declined",
        "review_note": reason,
        "reviewed_at": datetime.now(UTC).isoformat(),
        "reviewed_by": str(staff_id),
    }
    updated = (
        await db.table("organizations").update(changes).eq("id", str(org_id)).execute()
    ).data[0]
    await audit.record(
        db,
        org_id=org_id,
        actor_id=staff_id,
        action="platform.church_declined",
        target_type="organization",
        target_id=org_id,
        metadata={"reason": reason},
    )
    html, text = email_templates.render(
        church=org["name"],
        heading="About your application to Emmaus",
        lines=[
            f"We could not approve {org['name']} this time.",
            f"Reason: {reason}",
            "You are welcome to reply or apply again with more details.",
        ],
        button="Contact us",
        url=f"{settings.web_origin.rstrip('/')}/contact",
    )
    await _tell_applicant(
        db, org, "church_declined", f"Your application for {org['name']}", html, text
    )
    return {**org, **updated}
