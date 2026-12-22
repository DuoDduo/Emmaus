"""The error log: unexpected errors from the API and from people's browsers, grouped.

The same error from the same place adds to one entry's count instead of filling the
list. A new kind of error, or one that comes back after it was marked fixed, emails the
owners, admins and the Engineering team once. Recording never breaks the request that
failed: every problem here is swallowed and logged.
"""

import hashlib
import logging
import re
from datetime import UTC, datetime, timedelta
from html import escape
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.schemas.console import AppErrorEntry, ClientError, ErrorUpdate
from app.services import audit, email_outbox
from app.services.staff import alert_recipients, profiles_by_id, teams_by_id

logger = logging.getLogger("emmaus.api")

# New kinds of browser error accepted in an hour, so a broken page or a script can't
# flood the list. Repeats of a known error only add to its count.
NEW_WEB_ERRORS_PER_HOUR = 50
_NUMBERS = re.compile(r"\b[0-9a-f]{8}-[0-9a-f-]{27,}\b|\b\d+\b", re.IGNORECASE)


def _now() -> datetime:
    return datetime.now(UTC)


def fingerprint(source: str, kind: str, location: str | None, message: str) -> str:
    """Ids and numbers are left out, so "session 41 not found" and "session 42 not found"
    count as one error."""
    shape = _NUMBERS.sub("#", f"{source}|{kind}|{location or ''}|{message[:200]}")
    return hashlib.sha256(shape.encode()).hexdigest()[:40]


async def _alert(db: AsyncClient, row: dict[str, Any], web_origin: str, reason: str) -> None:
    link = f"{web_origin}/platform?view=errors&id={row['id']}"
    where = row.get("location") or "unknown place"
    for person in await alert_recipients(db):
        await email_outbox.enqueue(
            db,
            to_email=person["email"],
            to_name=person.get("display_name"),
            subject=f"Emmaus error ({reason}): {row['kind']} at {where}"[:200],
            html=(
                f"<p><strong>{escape(row['kind'])}</strong> at {escape(where)}</p>"
                f"<p>{escape(row['message'])}</p>"
                f'<p><a href="{escape(link)}">Open it in the staff console</a></p>'
            ),
            text=f"{row['kind']} at {where}\n{row['message']}\n{link}",
            kind="error.alert",
            idempotency_key=f"error-alert:{row['id']}:{reason}:{row['last_seen_at']}",
            profile_id=person["id"],
        )


async def record(
    db: AsyncClient,
    *,
    source: str,
    kind: str,
    message: str,
    location: str | None = None,
    detail: str | None = None,
    profile_id: UUID | str | None = None,
    org_id: UUID | str | None = None,
    web_origin: str = "",
) -> None:
    """Adds one occurrence. Never raises."""
    try:
        await _record(
            db,
            source=source,
            kind=kind[:120] or "Error",
            message=(message or kind)[:500],
            location=(location or "")[:300] or None,
            detail=(detail or "")[-4000:] or None,
            profile_id=str(profile_id) if profile_id else None,
            org_id=str(org_id) if org_id else None,
            web_origin=web_origin,
        )
    except Exception:
        logger.exception("Could not record an error")


async def _record(db: AsyncClient, *, web_origin: str, **error: Any) -> None:
    key = fingerprint(error["source"], error["kind"], error["location"], error["message"])
    now = _now().isoformat()
    found = await db.table("app_errors").select("*").eq("fingerprint", key).limit(1).execute()
    if found.data:
        row = found.data[0]
        came_back = row["status"] == "resolved"
        values: dict[str, Any] = {
            "occurrences": (row.get("occurrences") or 1) + 1,
            "last_seen_at": now,
            "message": error["message"],
            "detail": error["detail"] or row.get("detail"),
        }
        if error["profile_id"]:
            values["last_profile_id"] = error["profile_id"]
        if error["org_id"]:
            values["last_org_id"] = error["org_id"]
        if came_back:
            values["status"] = "new"
            values["resolved_at"] = None
        await db.table("app_errors").update(values).eq("id", str(row["id"])).execute()
        if came_back and web_origin:
            await _alert(db, {**row, **values}, web_origin, "came back")
        return
    if error["source"] == "web":
        since = (_now() - timedelta(hours=1)).isoformat()
        recent = await (
            db.table("app_errors")
            .select("id", count="exact")
            .eq("source", "web")
            .gte("first_seen_at", since)
            .execute()
        )
        if (recent.count or 0) >= NEW_WEB_ERRORS_PER_HOUR:
            return
    row = (
        await db.table("app_errors")
        .insert(
            {
                "fingerprint": key,
                "source": error["source"],
                "kind": error["kind"],
                "message": error["message"],
                "location": error["location"],
                "detail": error["detail"],
                "last_profile_id": error["profile_id"],
                "last_org_id": error["org_id"],
                "first_seen_at": now,
                "last_seen_at": now,
            }
        )
        .execute()
    ).data[0]
    if web_origin:
        await _alert(db, row, web_origin, "new")


async def record_client(
    db: AsyncClient, data: ClientError, profile_id: UUID | None, web_origin: str
) -> None:
    await record(
        db,
        source="web",
        kind=data.kind,
        message=data.message,
        location=data.location,
        detail=data.detail,
        profile_id=profile_id,
        web_origin=web_origin,
    )


# --- The console ---------------------------------------------------------------------------


async def _views(db: AsyncClient, rows: list[dict[str, Any]]) -> list[AppErrorEntry]:
    people = await profiles_by_id(db, [r.get("assignee_id") for r in rows])
    teams = await teams_by_id(db)
    org_ids = sorted({str(r["last_org_id"]) for r in rows if r.get("last_org_id")})
    churches: dict[str, str] = {}
    if org_ids:
        found = await db.table("organizations").select("id, name").in_("id", org_ids).execute()
        churches = {str(o["id"]): o["name"] for o in found.data}
    return [
        AppErrorEntry(
            **{
                k: r.get(k)
                for k in (
                    "id",
                    "source",
                    "kind",
                    "message",
                    "location",
                    "detail",
                    "occurrences",
                    "status",
                    "assignee_id",
                    "team_id",
                    "first_seen_at",
                    "last_seen_at",
                )
            },  # fmt: skip
            assignee_name=people.get(str(r.get("assignee_id")), {}).get("display_name"),
            team_name=teams.get(str(r.get("team_id")), {}).get("name"),
            last_church_name=churches.get(str(r.get("last_org_id"))),
        )
        for r in rows
    ]


async def list_errors(db: AsyncClient, status: str = "active") -> list[AppErrorEntry]:
    """`active` is new and investigating; or one status; or `all`. Newest first."""
    query = db.table("app_errors").select("*")
    if status == "active":
        query = query.in_("status", ("new", "investigating"))
    elif status in ("new", "investigating", "resolved", "ignored"):
        query = query.eq("status", status)
    rows = (await query.order("last_seen_at", desc=True).limit(300).execute()).data
    rows.sort(key=lambda r: str(r["last_seen_at"]), reverse=True)
    return await _views(db, rows)


async def get_error(db: AsyncClient, error_id: UUID) -> AppErrorEntry:
    found = await db.table("app_errors").select("*").eq("id", str(error_id)).execute()
    if not found.data:
        raise not_found("Error")
    return (await _views(db, found.data))[0]


async def update_error(
    db: AsyncClient, staff_id: UUID, error_id: UUID, data: ErrorUpdate
) -> AppErrorEntry:
    await get_error(db, error_id)
    values: dict[str, Any] = {}
    if data.status is not None:
        values["status"] = data.status
        values["resolved_at"] = _now().isoformat() if data.status == "resolved" else None
    if data.unassign:
        values["assignee_id"] = None
    elif data.assignee_id is not None:
        found = await (
            db.table("platform_admins")
            .select("profile_id")
            .eq("profile_id", str(data.assignee_id))
            .execute()
        )
        if not found.data:
            raise AppError(422, "Errors can only go to Emmaus staff")
        values["assignee_id"] = str(data.assignee_id)
    if data.clear_team:
        values["team_id"] = None
    elif data.team_id is not None:
        if str(data.team_id) not in await teams_by_id(db):
            raise AppError(422, "That team no longer exists")
        values["team_id"] = str(data.team_id)
    if values:
        await db.table("app_errors").update(values).eq("id", str(error_id)).execute()
        await audit.record(
            db,
            org_id=None,
            actor_id=staff_id,
            action="error.updated",
            target_type="app_error",
            target_id=error_id,
            metadata={k: v for k, v in values.items() if k != "resolved_at"},
        )
    return await get_error(db, error_id)
