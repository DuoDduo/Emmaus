"""In-app notifications, each person's choices, and fan-out to email.

Everything is filtered by org_id and the signed-in person's id: nobody can read or
mark another person's notifications, in this church or any other.
"""

from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from supabase import AsyncClient

from app.clients.push import PushProvider
from app.core.errors import not_found
from app.schemas.notification import (
    Notification,
    NotificationPreferences,
    NotificationPreferencesUpdate,
)
from app.services import church_messages, email_outbox
from app.services import push as phones
from app.services.email_templates import render

COLUMNS = "id, kind, title, body, link, read_at, created_at"
EmailChoice = Literal["email_reminders", "email_announcements"]


async def list_notifications(
    db: AsyncClient, org_id: UUID, profile_id: UUID, unread_only: bool = False
) -> list[Notification]:
    query = (
        db.table("notifications")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
    )
    if unread_only:
        query = query.is_("read_at", "null")
    result = await query.order("created_at", desc=True).limit(50).execute()
    return [Notification.model_validate(row) for row in result.data]


async def unread_count(db: AsyncClient, org_id: UUID, profile_id: UUID) -> int:
    result = await (
        db.table("notifications")
        .select("id", count="exact")
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .is_("read_at", "null")
        .execute()
    )
    return result.count or 0


async def mark_read(
    db: AsyncClient, org_id: UUID, profile_id: UUID, notification_id: UUID
) -> None:
    result = await (
        db.table("notifications")
        .update({"read_at": datetime.now(UTC).isoformat()})
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .eq("id", str(notification_id))
        .execute()
    )
    if not result.data:
        raise not_found("Notification")


async def mark_all_read(db: AsyncClient, org_id: UUID, profile_id: UUID) -> None:
    await (
        db.table("notifications")
        .update({"read_at": datetime.now(UTC).isoformat()})
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .is_("read_at", "null")
        .execute()
    )


async def get_preferences(
    db: AsyncClient, org_id: UUID | str, profile_id: UUID | str
) -> NotificationPreferences:
    result = await (
        db.table("notification_preferences")
        .select("email_reminders, email_announcements, in_app")
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        return NotificationPreferences()
    return NotificationPreferences.model_validate(result.data[0])


async def update_preferences(
    db: AsyncClient, org_id: UUID, profile_id: UUID, data: NotificationPreferencesUpdate
) -> NotificationPreferences:
    current = await get_preferences(db, org_id, profile_id)
    merged = current.model_copy(update=data.model_dump(exclude_none=True))
    row = {
        "org_id": str(org_id),
        "profile_id": str(profile_id),
        **merged.model_dump(),
        "updated_at": datetime.now(UTC).isoformat(),
    }
    table = db.table("notification_preferences")
    await table.upsert(row, on_conflict="org_id,profile_id").execute()
    return merged


async def notify(
    db: AsyncClient,
    *,
    org: dict[str, Any],
    recipient: dict[str, Any],
    kind: str,
    title: str,
    body: str,
    link: str,
    email_choice: EmailChoice | None,
    key: str,
    web_origin: str,
    email_lines: list[str] | None = None,
) -> bool:
    """Tells one person something, in the app and by email, as their choices allow.

    `recipient` has id, email and display_name. `key` makes the email idempotent.
    Returns whether they got it in the app: only those people may get it on a phone.
    """
    prefs = await get_preferences(db, org["id"], recipient["id"])
    if prefs.in_app:
        await (
            db.table("notifications")
            .insert(
                {
                    "org_id": str(org["id"]),
                    "profile_id": str(recipient["id"]),
                    "kind": kind,
                    "title": title[:160],
                    "body": body[:1000],
                    "link": link,
                }
            )
            .execute()
        )
    wants_email = email_choice is not None and getattr(prefs, email_choice)
    if wants_email and recipient.get("email"):
        styled = await church_messages.with_style(db, org)
        messages = styled["_messages"]
        values = {
            "name": church_messages.first_name(recipient.get("display_name")),
            "church": org["name"],
        }
        greeting = church_messages.fill(messages.greeting, values) if messages.greeting else None
        signature = (
            church_messages.fill(messages.signature, values) if messages.signature else None
        )
        url = f"{web_origin.rstrip('/')}{link}"
        html, text = render(
            church=org["name"],
            heading=title,
            lines=email_lines or body.splitlines() or [body],
            button="Open",
            url=url,
            brand_color=styled.get("brand_color"),
            logo_url=styled.get("logo_url"),
            greeting=greeting,
            signature=signature,
        )
        await email_outbox.enqueue(
            db,
            to_email=recipient["email"],
            to_name=recipient.get("display_name"),
            subject=f"{title} · {org['name']}",
            html=html,
            text=text,
            kind=kind,
            idempotency_key=key,
            org_id=org["id"],
            profile_id=recipient["id"],
            from_name=messages.sender_name,
            reply_to=messages.reply_to,
        )
    return prefs.in_app


async def announce(
    db: AsyncClient,
    org: dict[str, Any],
    actor_id: UUID,
    title: str,
    body: str,
    send_email: bool,
    web_origin: str,
    push: PushProvider | None = None,
) -> int:
    """Sends a pastor's announcement to every active member. Returns how many."""
    members = await active_members(db, org["id"])
    org = await church_messages.with_style(db, org)  # read once, not per member
    stamp = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    link = f"/c/{org['slug']}/notifications"
    told = []
    for member in members:
        shown = await notify(
            db,
            org=org,
            recipient=member,
            kind="church.announcement",
            title=title,
            body=body,
            link=link,
            email_choice="email_announcements" if send_email else None,
            key=f"announcement:{org['id']}:{actor_id}:{stamp}:{member['id']}",
            web_origin=web_origin,
        )
        if shown:
            told.append(member["id"])
    await phones.send(db, push, told, title=title, body=body, link=link)
    return len(members)


async def active_members(db: AsyncClient, org_id: UUID | str) -> list[dict[str, Any]]:
    """Every active member with the details needed to reach them."""
    result = await (
        db.table("organization_members")
        .select("profile_id, profiles!profile_id(display_name, email)")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .execute()
    )
    return [
        {
            "id": row["profile_id"],
            "display_name": (row.get("profiles") or {}).get("display_name"),
            "email": (row.get("profiles") or {}).get("email"),
        }
        for row in result.data
    ]
