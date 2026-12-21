"""A church's own wording for the emails and notices Emmaus sends for it.

Stored in organizations.message_settings (jsonb). Anything left empty falls back to
the Emmaus default, so a church that never opens the page gets the same messages
as before. Placeholders are filled from a fixed list; anything else in braces is
left exactly as typed.
"""

import re
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import not_found
from app.schemas.messages import MessageSettings
from app.services import audit

PLACEHOLDER = re.compile(r"\{(name|church|session|when)\}")

DEFAULTS = {
    "reminder": {"title": "Reminder: {session}", "body": "{session} starts {when}."},
    "cancelled": {"title": "Cancelled: {session}", "body": "{session} on {when} is cancelled."},
}


def first_name(display_name: str | None) -> str:
    return (display_name or "").strip().split(" ")[0] or "friend"


def fill(template: str, values: dict[str, str]) -> str:
    """Puts the known values in; unknown or missing placeholders stay as typed."""
    return PLACEHOLDER.sub(lambda m: values.get(m.group(1), m.group(0)), template)


def parse(raw: Any) -> MessageSettings:
    """Stored settings, tolerating old or partial values."""
    try:
        return MessageSettings.model_validate(raw or {})
    except ValueError:
        return MessageSettings()


def text(settings: MessageSettings, kind: str, values: dict[str, str]) -> tuple[str, str, bool]:
    """(title, body, customised) for 'reminder' or 'cancelled', filled in."""
    chosen = getattr(settings, kind)
    title = chosen.title or DEFAULTS[kind]["title"]
    body = chosen.body or DEFAULTS[kind]["body"]
    return fill(title, values), fill(body, values), bool(chosen.title or chosen.body)


async def get(db: AsyncClient, org_id: UUID | str) -> MessageSettings:
    result = await (
        db.table("organizations")
        .select("message_settings")
        .eq("id", str(org_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Church")
    return parse(result.data[0].get("message_settings"))


async def update(
    db: AsyncClient, org_id: UUID, actor_id: UUID, body: MessageSettings
) -> MessageSettings:
    stored = body.model_dump(exclude_none=True)
    await (
        db.table("organizations")
        .update({"message_settings": stored})
        .eq("id", str(org_id))
        .execute()
    )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action="church.messages_updated",
        target_type="organization",
        target_id=org_id,
    )
    return body


async def with_style(db: AsyncClient, org: dict[str, Any]) -> dict[str, Any]:
    """The org dict plus what emails need: brand colour, logo and message settings.

    Callers that send many messages (announcements, reminder runs) call this once and
    pass the result on, so each email does not read the church again.
    """
    if "_messages" in org:
        return org
    result = await (
        db.table("organizations")
        .select("brand_color, logo_url, message_settings")
        .eq("id", str(org["id"]))
        .limit(1)
        .execute()
    )
    row = result.data[0] if result.data else {}
    return {
        **org,
        "brand_color": row.get("brand_color"),
        "logo_url": row.get("logo_url"),
        "_messages": parse(row.get("message_settings")),
    }
