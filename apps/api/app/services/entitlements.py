"""What a church's plan allows. Limits live in the plans table (see docs/billing.md).

A missing limit, or null, means unlimited.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError

# Used if a church somehow has no subscription row: the most restrictive plan.
FALLBACK_LIMITS: dict[str, Any] = {
    "members": 200,
    "leaders": 3,
    "recording": True,
    "storage_gb": 2,
    "recording_retention_days": 7,
}


# A paid plan stays usable this long after its period ends, while a renewal comes in.
GRACE_PERIOD = timedelta(days=3)
LAPSED = {"cancelled", "incomplete"}
# Recordings are deleted for good, so a church that stops paying keeps them this much
# longer: time to renew, or to download them.
MEDIA_GRACE = timedelta(days=30)


def _when(value: Any) -> datetime | None:
    return datetime.fromisoformat(str(value).replace("Z", "+00:00")) if value else None


def is_lapsed(subscription: dict[str, Any], now: datetime) -> bool:
    """A card that fails once (past_due) keeps the plan for the same few days."""
    status = subscription.get("status")
    if status in LAPSED:
        return True
    end = _when(subscription.get("current_period_end"))
    if not end:
        return status == "past_due"
    if subscription.get("plan_id") == "free":
        return False
    return end + GRACE_PERIOD < now


async def _free_limits(db: AsyncClient) -> dict[str, Any]:
    result = await db.table("plans").select("limits").eq("id", "free").limit(1).execute()
    return (result.data[0].get("limits") if result.data else None) or FALLBACK_LIMITS


async def plan_limits(db: AsyncClient, org_id: UUID | str) -> dict[str, Any]:
    """The limits in force: the plan's, or the free plan's once a paid plan has lapsed."""
    result = await (
        db.table("subscriptions")
        .select("plan_id, status, current_period_end, plans(limits)")
        .eq("org_id", str(org_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        return FALLBACK_LIMITS
    subscription = result.data[0]
    if is_lapsed(subscription, datetime.now(UTC)):
        return await _free_limits(db)
    return (subscription.get("plans") or {}).get("limits") or FALLBACK_LIMITS


def keep_days(limits: dict[str, Any]) -> int | None:
    """How long library items are kept on this plan; None means until a leader deletes them."""
    days = limits.get("recording_retention_days")
    return int(days) if isinstance(days, int | float) and days > 0 else None


async def media_keep_days(db: AsyncClient, org_id: UUID | str) -> int | None:
    """How long to keep recordings: as the paid plan does until 30 days after it ended."""
    result = await (
        db.table("subscriptions")
        .select("plan_id, status, current_period_end, updated_at, plans(limits)")
        .eq("org_id", str(org_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        return keep_days(FALLBACK_LIMITS)
    subscription, now = result.data[0], datetime.now(UTC)
    if is_lapsed(subscription, now):
        dates = (subscription.get("current_period_end"), subscription.get("updated_at"))
        ended = max((day for day in map(_when, dates) if day), default=now)
        if ended + MEDIA_GRACE < now:
            return keep_days(await _free_limits(db))
    return keep_days((subscription.get("plans") or {}).get("limits") or FALLBACK_LIMITS)


async def require_feature(db: AsyncClient, org_id: UUID | str, feature: str, label: str) -> None:
    """Refuses with 403 when the plan does not include `feature` (e.g. recording)."""
    limits = await plan_limits(db, org_id)
    if limits.get(feature) is False:
        raise AppError(403, f"{label} is not included in your church's plan")


async def require_member_room(db: AsyncClient, org_id: UUID | str) -> None:
    """Refuses with 403 when one more active member would pass the plan's limit."""
    limit = (await plan_limits(db, org_id)).get("members")
    if limit is None:
        return
    result = await (
        db.table("organization_members")
        .select("profile_id", count="exact")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .execute()
    )
    if (result.count or 0) >= limit:
        raise AppError(403, f"Your church's plan allows {limit} members. Upgrade to add more.")


async def require_leader_room(db: AsyncClient, org_id: UUID | str) -> None:
    """Refuses with 403 when one more leader, pastor or admin would pass the plan's limit.

    The owner (the account holder) is not counted.
    """
    limit = (await plan_limits(db, org_id)).get("leaders")
    if limit is None:
        return
    result = await (
        db.table("organization_members")
        .select("profile_id", count="exact")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .in_("role", ["leader", "pastor", "admin"])
        .execute()
    )
    if (result.count or 0) >= limit:
        raise AppError(403, f"Your church's plan allows {limit} leaders. Upgrade to add more.")
