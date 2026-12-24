"""The email outbox: a queue kept in the email_outbox table.

Anything that wants to email someone calls `enqueue`. A cron job calls `send_due`,
which claims due rows one by one (an update that only succeeds while the row is
still 'queued', so two runs never send the same email), sends them, and records
the outcome. Failures are retried with growing gaps, up to max_attempts.
"""

import logging
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.clients.email import EmailError, EmailMessage, EmailProvider

logger = logging.getLogger("emmaus.outbox")

# Minutes to wait after the 1st, 2nd, 3rd... failed attempt.
RETRY_MINUTES = (1, 5, 15, 60, 240)
# A row stuck in 'sending' this long (the job died mid-send) is queued again.
STALE_LOCK = timedelta(minutes=10)
BATCH_SIZE = 50
OUTBOX_COLUMNS = (
    "id, to_email, to_name, subject, html_body, text_body, kind, attempts, max_attempts, "
    "from_name, reply_to"
)


def retry_delay(attempts: int) -> timedelta:
    return timedelta(minutes=RETRY_MINUTES[min(attempts, len(RETRY_MINUTES)) - 1])


@dataclass(frozen=True, kw_only=True)
class Email:
    """One email to queue. The same idempotency_key twice queues it only once."""

    to_email: str
    subject: str
    html: str
    text: str
    kind: str
    idempotency_key: str
    org_id: UUID | str | None = None
    profile_id: UUID | str | None = None
    to_name: str | None = None
    send_after: datetime | None = None
    from_name: str | None = None
    reply_to: str | None = None


def _row(email: Email) -> dict[str, Any]:
    return {
        "org_id": str(email.org_id) if email.org_id else None,
        "profile_id": str(email.profile_id) if email.profile_id else None,
        "to_email": email.to_email,
        "to_name": email.to_name,
        "from_name": email.from_name[:70] if email.from_name else None,
        "reply_to": email.reply_to,
        "subject": email.subject[:200],
        "html_body": email.html,
        "text_body": email.text,
        "kind": email.kind,
        "idempotency_key": email.idempotency_key,
        "status": "queued",
        "attempts": 0,
        "max_attempts": 5,
        "next_attempt_at": (email.send_after or datetime.now(UTC)).isoformat(),
    }


async def enqueue_many(db: AsyncClient, emails: Sequence[Email]) -> None:
    if not emails:
        return
    await (
        db.table("email_outbox")
        .upsert(
            [_row(email) for email in emails],
            on_conflict="idempotency_key",
            ignore_duplicates=True,
        )
        .execute()
    )


async def enqueue(db: AsyncClient, **email: Any) -> None:
    """Queues one email; see `Email` for its fields."""
    await enqueue_many(db, [Email(**email)])


async def _release_stale(db: AsyncClient, now: datetime) -> None:
    await (
        db.table("email_outbox")
        .update({"status": "queued", "locked_at": None})
        .eq("status", "sending")
        .lt("locked_at", (now - STALE_LOCK).isoformat())
        .execute()
    )


async def _claim(db: AsyncClient, row_id: str, now: datetime) -> bool:
    result = await (
        db.table("email_outbox")
        .update({"status": "sending", "locked_at": now.isoformat()})
        .eq("id", row_id)
        .eq("status", "queued")
        .execute()
    )
    return bool(result.data)


async def _finish(db: AsyncClient, row_id: str, values: dict[str, Any]) -> None:
    await db.table("email_outbox").update({**values, "locked_at": None}).eq("id", row_id).execute()


async def send_due(
    db: AsyncClient, provider: EmailProvider, now: datetime | None = None
) -> dict[str, int]:
    """Sends every due email (up to BATCH_SIZE). Returns counts for the job log."""
    now = now or datetime.now(UTC)
    await _release_stale(db, now)
    due = await (
        db.table("email_outbox")
        .select(OUTBOX_COLUMNS)
        .eq("status", "queued")
        .lte("next_attempt_at", now.isoformat())
        .order("next_attempt_at")
        .limit(BATCH_SIZE)
        .execute()
    )
    counts = {"sent": 0, "retrying": 0, "failed": 0}
    for row in due.data:
        if not await _claim(db, row["id"], now):
            continue  # another run took it
        attempts = int(row["attempts"]) + 1
        message = EmailMessage(
            to_email=row["to_email"],
            to_name=row.get("to_name"),
            subject=row["subject"],
            html=row["html_body"],
            text=row["text_body"],
            tags=[row["kind"]],
            from_name=row.get("from_name"),
            reply_to=row.get("reply_to"),
        )
        try:
            message_id = await provider.send(message)
        except EmailError as exc:
            final = not exc.retryable or attempts >= int(row["max_attempts"])
            await _finish(
                db,
                row["id"],
                {
                    "status": "failed" if final else "queued",
                    "attempts": attempts,
                    "last_error": str(exc)[:500],
                    "provider": provider.name,
                    "next_attempt_at": (now + retry_delay(attempts)).isoformat(),
                },
            )
            counts["failed" if final else "retrying"] += 1
            continue
        await _finish(
            db,
            row["id"],
            {
                "status": "sent",
                "attempts": attempts,
                "last_error": None,
                "provider": provider.name,
                "provider_message_id": message_id or None,
                "sent_at": now.isoformat(),
            },
        )
        counts["sent"] += 1
    if any(counts.values()):
        logger.info("Email outbox run: %s", counts)
    return counts
