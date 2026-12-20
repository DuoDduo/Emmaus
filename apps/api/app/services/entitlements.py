"""What a church's plan allows. Limits live in the plans table (see docs/billing.md).

A missing limit, or null, means unlimited.
"""

from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError

# Used if a church somehow has no subscription row: the most restrictive plan.
FALLBACK_LIMITS: dict[str, Any] = {"members": 50, "leaders": 3, "recording": False}


async def plan_limits(db: AsyncClient, org_id: UUID | str) -> dict[str, Any]:
    result = await (
        db.table("subscriptions")
        .select("plan_id, plans(limits)")
        .eq("org_id", str(org_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        return FALLBACK_LIMITS
    return (result.data[0].get("plans") or {}).get("limits") or FALLBACK_LIMITS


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
