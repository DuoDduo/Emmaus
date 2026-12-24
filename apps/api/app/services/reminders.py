"""Members ask to be reminded before a session; the reminder job delivers them.

- Creating a reminder stores remind_at and minutes_before.
- Moving a session moves its unsent reminders (`reschedule_for_session`).
- Cancelling a session cancels them and tells those members (`cancel_for_session`).
- `deliver_due` (run by /jobs/tick) claims each due reminder once, then sends an
  in-app notice and, if the member allows it, an email. Times are written in the
  church's own time zone.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from supabase import AsyncClient

from app.clients.push import PushProvider
from app.core.errors import AppError, not_found
from app.schemas.reminder import Reminder, ReminderCreate
from app.services import church_messages, notifications
from app.services import push as phones
from app.services.sessions import get_session_row

COLUMNS = "id, session_id, channel, remind_at, sent_at"
BATCH_SIZE = 100


async def list_reminders(db: AsyncClient, org_id: UUID, profile_id: UUID) -> list[Reminder]:
    """The member's reminders in this church that have not been sent or cancelled."""
    result = await (
        db.table("reminders")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .is_("sent_at", "null")
        .is_("cancelled_at", "null")
        .order("remind_at")
        .execute()
    )
    return [Reminder.model_validate(row) for row in result.data]


async def create_reminder(
    db: AsyncClient, org_id: UUID, profile_id: UUID, data: ReminderCreate
) -> Reminder:
    """Creates or moves a reminder. One reminder per session and channel."""
    session = await get_session_row(db, org_id, data.session_id)
    if session["status"] in ("ended", "cancelled"):
        raise AppError(409, "This session is no longer on the schedule")
    starts_at = datetime.fromisoformat(session["starts_at"])
    remind_at = starts_at - timedelta(minutes=data.minutes_before)
    if remind_at < datetime.now(UTC):
        raise AppError(422, "That reminder time has already passed")

    row = {
        "org_id": str(org_id),
        "session_id": str(data.session_id),
        "profile_id": str(profile_id),
        "channel": data.channel,
        "remind_at": remind_at.isoformat(),
        "minutes_before": data.minutes_before,
        "sent_at": None,
        "cancelled_at": None,
    }
    result = await (
        db.table("reminders").upsert(row, on_conflict="session_id,profile_id,channel").execute()
    )
    return Reminder.model_validate(result.data[0])


async def delete_reminder(
    db: AsyncClient, org_id: UUID, profile_id: UUID, reminder_id: UUID
) -> None:
    """Members can only delete their own reminders."""
    result = await (
        db.table("reminders")
        .delete()
        .eq("org_id", str(org_id))
        .eq("id", str(reminder_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Reminder")


async def _pending_for_session(db: AsyncClient, org_id: UUID, session_id: UUID) -> list[dict]:
    result = await (
        db.table("reminders")
        .select("id, profile_id, minutes_before")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .is_("sent_at", "null")
        .is_("cancelled_at", "null")
        .execute()
    )
    return result.data


async def reschedule_for_session(
    db: AsyncClient, org_id: UUID, session_id: UUID, starts_at: datetime
) -> int:
    """A session moved: each unsent reminder keeps its offset from the new start."""
    rows = await _pending_for_session(db, org_id, session_id)
    for row in rows:
        remind_at = starts_at - timedelta(minutes=int(row.get("minutes_before") or 60))
        await (
            db.table("reminders")
            .update({"remind_at": remind_at.isoformat()})
            .eq("org_id", str(org_id))
            .eq("id", row["id"])
            .execute()
        )
    return len(rows)


async def cancel_for_session(
    db: AsyncClient,
    org: dict[str, Any],
    session: dict[str, Any],
    web_origin: str,
    push: PushProvider | None = None,
) -> int:
    """A session was cancelled: cancel its reminders and tell those members."""
    rows = await _pending_for_session(db, org["id"], session["id"])
    now = datetime.now(UTC).isoformat()
    for row in rows:
        await (
            db.table("reminders")
            .update({"cancelled_at": now})
            .eq("org_id", str(org["id"]))
            .eq("id", row["id"])
            .execute()
        )
    org = await church_messages.with_style(db, org)
    for profile_id in {row["profile_id"] for row in rows}:
        recipient = await _profile(db, profile_id)
        if not recipient:
            continue
        title, body, _ = church_messages.text(
            org["_messages"],
            "cancelled",
            _values(org, session, recipient),
        )
        shown = await notifications.notify(
            db,
            org=org,
            recipient=recipient,
            kind="session.cancelled",
            title=title,
            body=body,
            link=f"/c/{org['slug']}/schedule",
            email_choice="email_reminders",
            key=f"cancelled:{session['id']}:{profile_id}",
            web_origin=web_origin,
        )
        if shown:
            link = f"/c/{org['slug']}/schedule"
            await phones.send(db, push, [profile_id], title=title, body=body, link=link)
    return len(rows)


async def drop_for_session(db: AsyncClient, org_id: UUID | str, session_id: UUID | str) -> int:
    """A session was marked complete before its time: its reminders are not sent. Nobody
    is told, because nothing was taken away from them."""
    rows = await _pending_for_session(db, org_id, session_id)
    now = datetime.now(UTC).isoformat()
    for row in rows:
        await (
            db.table("reminders")
            .update({"cancelled_at": now})
            .eq("org_id", str(org_id))
            .eq("id", row["id"])
            .execute()
        )
    return len(rows)


def _values(
    org: dict[str, Any], session: dict[str, Any], recipient: dict[str, Any]
) -> dict[str, str]:
    """What {name}, {church}, {session} and {when} stand for in this message."""
    return {
        "name": church_messages.first_name(recipient.get("display_name")),
        "church": org["name"],
        "session": session["title"],
        "when": church_time(session["starts_at"], org),
    }


def church_time(iso: str, org: dict[str, Any]) -> str:
    """'Tuesday 22 December, 7:00 PM (Africa/Lagos)' in the church's time zone."""
    zone_name = org.get("timezone") or "UTC"
    try:
        zone = ZoneInfo(zone_name)
    except (ZoneInfoNotFoundError, ValueError):
        zone, zone_name = ZoneInfo("UTC"), "UTC"
    local = datetime.fromisoformat(iso).astimezone(zone)
    hour = local.strftime("%I").lstrip("0") or "12"
    return f"{local:%A} {local.day} {local:%B}, {hour}:{local:%M %p} ({zone_name})"


async def _profile(db: AsyncClient, profile_id: str) -> dict[str, Any] | None:
    result = await (
        db.table("profiles")
        .select("id, display_name, email")
        .eq("id", str(profile_id))
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _is_active_member(db: AsyncClient, org_id: str, profile_id: str) -> bool:
    """Someone suspended or removed since they asked gets nothing more from the church."""
    result = await (
        db.table("organization_members")
        .select("status")
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .limit(1)
        .execute()
    )
    return bool(result.data) and result.data[0]["status"] == "active"


async def _org(db: AsyncClient, org_id: str, cache: dict[str, Any]) -> dict[str, Any] | None:
    if org_id not in cache:
        result = await (
            db.table("organizations")
            .select("id, slug, name, timezone, status")
            .eq("id", org_id)
            .limit(1)
            .execute()
        )
        cache[org_id] = result.data[0] if result.data else None
    return cache[org_id]


async def _session(db: AsyncClient, org_id: str, session_id: str) -> dict[str, Any] | None:
    result = await (
        db.table("sessions")
        .select("id, title, starts_at, status")
        .eq("org_id", org_id)
        .eq("id", session_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _claim(db: AsyncClient, reminder_id: str, now: datetime) -> bool:
    """Marks the reminder sent; only the run that flips it from null delivers it."""
    result = await (
        db.table("reminders")
        .update({"sent_at": now.isoformat()})
        .eq("id", reminder_id)
        .is_("sent_at", "null")
        .execute()
    )
    return bool(result.data)


async def deliver_due(
    db: AsyncClient,
    web_origin: str,
    now: datetime | None = None,
    push: PushProvider | None = None,
) -> dict[str, int]:
    """Delivers every reminder whose time has come. Safe to run twice at once."""
    now = now or datetime.now(UTC)
    due = await (
        db.table("reminders")
        .select("id, org_id, session_id, profile_id, channel, remind_at")
        .is_("sent_at", "null")
        .is_("cancelled_at", "null")
        .lte("remind_at", now.isoformat())
        .order("remind_at")
        .limit(BATCH_SIZE)
        .execute()
    )
    counts = {"delivered": 0, "skipped": 0}
    orgs: dict[str, Any] = {}
    for row in due.data:
        if not await _claim(db, row["id"], now):
            continue
        org = await _org(db, str(row["org_id"]), orgs)
        session = await _session(db, str(row["org_id"]), str(row["session_id"]))
        recipient = await _profile(db, row["profile_id"])
        usable = org and org["status"] == "active" and recipient
        usable = usable and await _is_active_member(db, org["id"], row["profile_id"])
        if not usable or not session or session["status"] not in ("scheduled", "live"):
            counts["skipped"] += 1
            continue
        org = orgs[str(row["org_id"])] = await church_messages.with_style(db, org)
        when = church_time(session["starts_at"], org)
        title, body, custom = church_messages.text(
            org["_messages"], "reminder", _values(org, session, recipient)
        )
        notice = body if custom else f"Starts {when}."
        link = f"/c/{org['slug']}/sessions/{session['id']}"
        shown = await notifications.notify(
            db,
            org=org,
            recipient=recipient,
            kind="session.reminder",
            title=title,
            body=notice,
            link=link,
            email_choice="email_reminders" if row["channel"] == "email" else None,
            key=f"reminder:{row['id']}:{row['remind_at']}",
            web_origin=web_origin,
            email_lines=(
                body.splitlines()
                if custom
                else [f"{session['title']} starts {when}.", "Join from the link below."]
            ),
        )
        if shown:
            await phones.send(db, push, [recipient["id"]], title=title, body=notice, link=link)
        counts["delivered"] += 1
    return counts
