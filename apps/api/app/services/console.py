"""The staff console's overview and the detail pages for one church and one person."""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import not_found
from app.schemas.console import (
    ChurchDetail,
    ChurchPerson,
    Overview,
    PersonChurch,
    PersonDetail,
)
from app.services import support
from app.services.platform import JOBS, count
from app.services.staff import profiles_by_id

# Background jobs run every 10 minutes; past this they are late enough to look into.
JOBS_STALE_AFTER = timedelta(minutes=30)
LEADER_ROLES = ("owner", "admin", "pastor", "leader")


async def _count(query: Any) -> int:
    result = await query.limit(1).execute()
    return result.count or 0


async def overview(db: AsyncClient, staff_id: UUID, now: datetime | None = None) -> Overview:
    now = now or datetime.now(UTC)
    week_ago = (now - timedelta(days=7)).isoformat()
    day_ago = (now - timedelta(days=1)).isoformat()
    tickets = (
        await db.table("support_tickets")
        .select("assignee_id, priority")
        .in_("status", support.OPEN)
        .execute()
    ).data
    last_tick = await (
        db.table("job_runs")
        .select("started_at")
        .in_("job", list(JOBS))
        .order("started_at", desc=True)
        .limit(1)
        .execute()
    )
    stale = True
    if last_tick.data:
        started = last_tick.data[0]["started_at"]
        when = started if isinstance(started, datetime) else datetime.fromisoformat(started)
        stale = now - when > JOBS_STALE_AFTER
    return Overview(
        churches_active=await count(db, "organizations", status="active"),
        churches_pending=await count(db, "organizations", status="pending"),
        churches_suspended=await count(db, "organizations", status="suspended"),
        people=await _count(db.table("profiles").select("id", count="exact")),
        people_new_this_week=await _count(
            db.table("profiles").select("id", count="exact").gte("created_at", week_ago)
        ),
        people_suspended=await _count(
            db.table("profiles").select("id", count="exact").not_.is_("suspended_at", "null")
        ),
        tickets_open=len(tickets),
        tickets_unassigned=sum(1 for t in tickets if not t.get("assignee_id")),
        tickets_urgent=sum(1 for t in tickets if t.get("priority") in ("urgent", "high")),
        tickets_mine=sum(1 for t in tickets if str(t.get("assignee_id")) == str(staff_id)),
        errors_new=await count(db, "app_errors", status="new"),
        errors_last_day=await _count(
            db.table("app_errors").select("id", count="exact").gte("last_seen_at", day_ago)
        ),
        jobs_stale=stale,
        deletion_requests=await _count(
            db.table("profiles")
            .select("id", count="exact")
            .not_.is_("deletion_requested_at", "null")
        ),
    )


async def church_detail(
    db: AsyncClient, org_id: UUID, now: datetime | None = None
) -> ChurchDetail:
    now = now or datetime.now(UTC)
    found = await db.table("organizations").select("*").eq("id", str(org_id)).execute()
    if not found.data:
        raise not_found("Church")
    org = found.data[0]
    members = (
        await db.table("organization_members")
        .select("profile_id, role, status")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .execute()
    ).data
    leaders = [m for m in members if m["role"] in LEADER_ROLES]
    people = await profiles_by_id(db, [m["profile_id"] for m in leaders])
    order = {role: i for i, role in enumerate(LEADER_ROLES)}
    sub = await db.table("subscriptions").select("plan_id").eq("org_id", str(org_id)).execute()
    sessions = await _count(
        db.table("sessions")
        .select("id", count="exact")
        .eq("org_id", str(org_id))
        .gte("starts_at", (now - timedelta(days=30)).isoformat())
    )
    return ChurchDetail(
        id=org["id"],
        name=org["name"],
        slug=org["slug"],
        status=org["status"],
        plan_id=sub.data[0]["plan_id"] if sub.data else None,
        created_at=org["created_at"],
        members=len(members),
        leaders=sorted(
            (
                ChurchPerson(
                    profile_id=m["profile_id"],
                    display_name=people.get(str(m["profile_id"]), {}).get("display_name")
                    or "Member",
                    email=people.get(str(m["profile_id"]), {}).get("email"),
                    role=m["role"],
                )
                for m in leaders
            ),
            key=lambda p: (order.get(p.role, 9), p.display_name.lower()),
        ),
        sessions_last_30_days=sessions,
        tickets=await support.tickets_for(db, org_id=org_id),
    )


async def person_detail(db: AsyncClient, profile_id: UUID) -> PersonDetail:
    found = await (
        db.table("profiles")
        .select(
            "id, display_name, email, created_at, suspended_at, suspended_reason, "
            "deletion_requested_at"
        )
        .eq("id", str(profile_id))
        .execute()
    )
    if not found.data:
        raise not_found("Person")
    memberships = (
        await db.table("organization_members")
        .select("org_id, role, status")
        .eq("profile_id", str(profile_id))
        .execute()
    ).data
    orgs: dict[str, dict[str, Any]] = {}
    org_ids = sorted({str(m["org_id"]) for m in memberships})
    if org_ids:
        rows = (
            await db.table("organizations").select("id, name, slug").in_("id", org_ids).execute()
        )
        orgs = {str(o["id"]): o for o in rows.data}
    staff = await (
        db.table("platform_admins").select("role").eq("profile_id", str(profile_id)).execute()
    )
    return PersonDetail(
        **found.data[0],
        staff_role=(staff.data[0].get("role") or "owner") if staff.data else None,
        churches=[
            PersonChurch(
                org_id=m["org_id"],
                name=orgs[str(m["org_id"])]["name"],
                slug=orgs[str(m["org_id"])]["slug"],
                role=m["role"],
                status=m["status"],
            )
            for m in memberships
            if str(m["org_id"]) in orgs
        ],
        tickets=await support.tickets_for(db, requester_id=profile_id),
    )
