"""Tells a church's owner before a plan paid with Paystack runs out.

Stripe charges again by itself; Paystack does not, so without a word the church would
simply drop to Free. One email five days before and one the day before (each is queued
once, by its idempotency key). Run by /jobs/tick.
"""

from datetime import UTC, datetime, timedelta
from typing import Any

from supabase import AsyncClient

from app.services import email_outbox, email_templates

# Days before the end, smallest first.
NOTICE_DAYS = (1, 5)
BATCH_SIZE = 200


async def _owners(db: AsyncClient, org_ids: list[str]) -> dict[str, dict[str, Any]]:
    """Each church's owner, by church id."""
    links = await (
        db.table("organization_members")
        .select("org_id, profile_id")
        .in_("org_id", org_ids)
        .eq("role", "owner")
        .execute()
    )
    ids = sorted({str(row["profile_id"]) for row in links.data})
    if not ids:
        return {}
    people = await db.table("profiles").select("id, display_name, email").in_("id", ids).execute()
    by_id = {str(row["id"]): row for row in people.data}
    return {
        str(row["org_id"]): by_id[str(row["profile_id"])]
        for row in links.data
        if by_id.get(str(row["profile_id"]), {}).get("email")
    }


async def send_due(db: AsyncClient, web_origin: str) -> dict[str, int]:
    now = datetime.now(UTC)
    ending = await (
        db.table("subscriptions")
        .select("org_id, current_period_end, plans(name), organizations(name, slug, status)")
        .eq("provider", "paystack")
        .eq("status", "active")
        .gte("current_period_end", now.isoformat())
        .lte("current_period_end", (now + timedelta(days=NOTICE_DAYS[-1])).isoformat())
        .order("current_period_end")
        .limit(BATCH_SIZE)
        .execute()
    )
    rows = [r for r in ending.data if (r.get("organizations") or {}).get("status") == "active"]
    if not rows:
        return {"checked": 0}
    owners = await _owners(db, sorted({str(r["org_id"]) for r in rows}))
    emails = []
    for row in rows:
        owner = owners.get(str(row["org_id"]))
        if not owner:
            continue
        ends = datetime.fromisoformat(str(row["current_period_end"]).replace("Z", "+00:00"))
        notice = next(days for days in NOTICE_DAYS if ends <= now + timedelta(days=days))
        church, plan = row["organizations"], (row.get("plans") or {}).get("name") or "paid"
        day = f"{ends:%A} {ends.day} {ends:%B %Y}"
        html, text = email_templates.render(
            church=church["name"],
            heading=f"Your {plan} plan ends on {day}",
            lines=[
                "Paystack payments do not renew by themselves. Renew now and the new time is "
                "added to what you have left, so you lose nothing by paying early.",
                "If you do nothing, your church moves to the Free plan's limits. "
                "Nobody is removed, and your recordings are kept for another 30 days. After "
                "that, Free keeps recordings for 7 days only.",
            ],
            button="Renew your plan",
            url=f"{web_origin}/c/{church['slug']}/admin/billing",
        )
        emails.append(
            email_outbox.Email(
                to_email=owner["email"],
                to_name=owner.get("display_name"),
                subject=f"{church['name']}: your {plan} plan ends on {day}",
                html=html,
                text=text,
                kind="billing.ending",
                idempotency_key=f"plan-ending:{row['org_id']}:{ends.date()}:{notice}",
                org_id=str(row["org_id"]),
                profile_id=str(owner["id"]),
            )
        )
    await email_outbox.enqueue_many(db, emails)
    return {"checked": len(emails)}
