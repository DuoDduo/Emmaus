"""The audit log: who did what in a church. Rows are only ever added."""

import logging
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.schemas.audit import AuditEntry

logger = logging.getLogger("emmaus.audit")


async def record(
    db: AsyncClient,
    *,
    org_id: UUID | str | None,
    actor_id: UUID | str | None,
    action: str,
    target_type: str | None = None,
    target_id: UUID | str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Adds one entry. A failure is logged but never undoes the action itself."""
    row = {
        "org_id": str(org_id) if org_id else None,
        "actor_id": str(actor_id) if actor_id else None,
        "action": action,
        "target_type": target_type,
        "target_id": str(target_id) if target_id else None,
        "metadata": metadata or {},
    }
    try:
        await db.table("audit_logs").insert(row).execute()
    except Exception:
        logger.exception("Could not write audit entry %s", action)


async def list_entries(db: AsyncClient, org_id: UUID, limit: int = 100) -> list[AuditEntry]:
    """Newest first."""
    result = await (
        db.table("audit_logs")
        .select(
            "id, action, actor_id, target_type, target_id, metadata, created_at, "
            "profiles!actor_id(display_name)"
        )
        .eq("org_id", str(org_id))
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    return [
        AuditEntry.model_validate(
            {**row, "actor_name": (row.get("profiles") or {}).get("display_name")}
        )
        for row in result.data
    ]
