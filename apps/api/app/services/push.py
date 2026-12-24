"""Phones that agreed to notifications, and sending to them.

A push only repeats a notice the person was just given in the app (see notifications.py),
so who may hear about what is decided in one place. Sending never raises: a phone that
cannot be reached must not stop the notice itself or the email.
"""

import logging
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.clients.push import MAX_MESSAGES, MAX_RECEIPTS, PushProvider
from app.core.errors import not_found
from app.schemas.device import Device, DeviceCreate

logger = logging.getLogger("emmaus.push")

GONE = "DeviceNotRegistered"  # the app was removed, or its notifications turned off
RECEIPT_AFTER = timedelta(minutes=15)  # how long Expo asks to wait before checking


async def register(db: AsyncClient, profile_id: UUID, data: DeviceCreate) -> Device:
    """Remembers this phone for this person, taking it over from whoever had it before."""
    row = {
        "profile_id": str(profile_id),
        "token": data.token,
        "platform": data.platform,
        "last_seen_at": datetime.now(UTC).isoformat(),
    }
    result = await db.table("push_devices").upsert(row, on_conflict="token").execute()
    return Device.model_validate(result.data[0])


async def remove(db: AsyncClient, profile_id: UUID, device_id: UUID) -> None:
    """People can only remove their own phones."""
    result = await (
        db.table("push_devices")
        .delete()
        .eq("id", str(device_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Device")


async def remove_all(db: AsyncClient, profile_id: UUID) -> None:
    await db.table("push_devices").delete().eq("profile_id", str(profile_id)).execute()


async def send(
    db: AsyncClient,
    push: PushProvider | None,
    profile_ids: Iterable[UUID | str],
    *,
    title: str,
    body: str,
    link: str,
) -> int:
    """Sends one notice to every phone of these people. Returns how many Expo accepted."""
    people = [str(profile_id) for profile_id in profile_ids]
    if push is None or not people:
        return 0
    accepted = 0
    try:
        for start in range(0, len(people), MAX_MESSAGES):
            found = await (
                db.table("push_devices")
                .select("id, token")
                .in_("profile_id", people[start : start + MAX_MESSAGES])
                .execute()
            )
            for first in range(0, len(found.data), MAX_MESSAGES):
                devices = found.data[first : first + MAX_MESSAGES]
                accepted += await _send_batch(db, push, devices, title, body, link)
    except Exception:
        logger.exception("Push notifications were not sent")
    return accepted


async def _send_batch(
    db: AsyncClient,
    push: PushProvider,
    devices: list[dict[str, Any]],
    title: str,
    body: str,
    link: str,
) -> int:
    tickets = await push.send(
        [
            {
                "to": device["token"],
                "title": title[:160],
                "body": body[:240],
                "data": {"link": link},
                "sound": "default",
                "channelId": "default",
                "priority": "high",
            }
            for device in devices
        ]
    )
    now = datetime.now(UTC).isoformat()
    accepted = 0
    for device, ticket in zip(devices, tickets, strict=False):
        if ticket.get("status") == "ok":
            accepted += 1
            values = {"ticket_id": ticket.get("id"), "ticket_at": now}
            await db.table("push_devices").update(values).eq("id", device["id"]).execute()
        elif _reason(ticket) == GONE:
            await db.table("push_devices").delete().eq("id", device["id"]).execute()
        else:
            logger.warning("Expo refused a push: %s", _reason(ticket) or "no reason given")
    return accepted


def _reason(answer: dict[str, Any]) -> str | None:
    return (answer.get("details") or {}).get("error")


async def check_receipts(
    db: AsyncClient, push: PushProvider, now: datetime | None = None
) -> dict[str, int]:
    """Asks Expo what became of recent sends, and forgets phones that are gone."""
    counts = {"checked": 0, "removed": 0}
    before = (now or datetime.now(UTC)) - RECEIPT_AFTER
    try:
        due = await (
            db.table("push_devices")
            .select("id, ticket_id")
            .not_.is_("ticket_id", "null")
            .lte("ticket_at", before.isoformat())
            .limit(MAX_RECEIPTS)
            .execute()
        )
        if not due.data:
            return counts
        receipts = await push.receipts([row["ticket_id"] for row in due.data])
        for row in due.data:
            counts["checked"] += 1
            # Matching the ticket too: a newer send in the meantime is left to be checked.
            table = db.table("push_devices")
            if _reason(receipts.get(row["ticket_id"], {})) == GONE:
                query = table.delete()
                counts["removed"] += 1
            else:
                query = table.update({"ticket_id": None, "ticket_at": None})
            await query.eq("id", row["id"]).eq("ticket_id", row["ticket_id"]).execute()
    except Exception:
        logger.exception("Push receipts were not checked")
    return counts
