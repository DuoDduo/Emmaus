"""Background jobs, run by a scheduler instead of always-on workers.

Vercel Cron calls these with GET and `Authorization: Bearer <CRON_SECRET>`; any
other scheduler may use POST with the same header. The database is the queue,
so running a job twice at once, or late, is safe.
"""

import time
from collections.abc import Awaitable, Callable

from fastapi import APIRouter, Depends

from app.api.deps import R2, AppSettings, Db, Email, LiveKit, Push, require_cron
from app.services import email_outbox, plan_notices, push, recordings, reminders, sessions
from app.services.platform import track_run

# How long one run may keep sending. The host stops a request that runs for too long, and
# the timer starts the next run minutes later.
SENDING_SECONDS = 40

router = APIRouter(prefix="/jobs", tags=["Jobs"], dependencies=[Depends(require_cron)])


@router.api_route("/emails", methods=["GET", "POST"])
async def send_emails(db: Db, email: Email) -> dict[str, int]:
    """Sends due emails from the outbox, with retries."""
    async with track_run(db, "emails") as run:
        run.result = await email_outbox.send_due(db, email)
    return run.result


@router.api_route("/reminders", methods=["GET", "POST"])
async def deliver_reminders(db: Db, settings: AppSettings, phones: Push) -> dict[str, int]:
    """Turns due reminders into notifications and queued emails."""
    async with track_run(db, "reminders") as run:
        run.result = await reminders.deliver_due(db, settings.web_origin, push=phones)
    return run.result


@router.api_route("/media", methods=["GET", "POST"])
async def expire_media(db: Db, r2: R2, settings: AppSettings) -> dict[str, int]:
    """Deletes library items past their plan's keep time (7 days on Free)."""
    async with track_run(db, "media") as run:
        run.result = await recordings.expire_due(db, r2, settings)
    return run.result


@router.api_route("/sessions", methods=["GET", "POST"])
async def end_stale_sessions(db: Db, livekit: LiveKit) -> dict[str, int]:
    """Ends live sessions left empty past their planned end (nobody pressed End)."""
    async with track_run(db, "sessions") as run:
        run.result = await sessions.end_stale(db, livekit)
    return run.result


async def _until_empty(
    job: Callable[[], Awaitable[dict[str, int]]], batch_size: int, deadline: float
) -> dict[str, int]:
    """Repeats a job that works in batches until its queue is empty or time is up, so
    the people at the end of a long queue do not wait for the next run."""
    totals = await job()
    done = sum(totals.values())
    while done >= batch_size and time.monotonic() < deadline:
        counts = await job()
        done = sum(counts.values())
        totals = {name: totals[name] + counts[name] for name in totals}
    return totals


@router.api_route("/tick", methods=["GET", "POST"])
async def tick(
    db: Db, email: Email, r2: R2, settings: AppSettings, livekit: LiveKit, phones: Push
) -> dict[str, dict[str, int]]:
    """Every job in order (reminders first, so their emails go out in the same run)."""
    deadline = time.monotonic() + SENDING_SECONDS
    async with track_run(db, "tick") as run:
        run.result = {
            "reminders": await _until_empty(
                lambda: reminders.deliver_due(db, settings.web_origin, push=phones),
                reminders.BATCH_SIZE,
                deadline,
            ),
            "plans": await plan_notices.send_due(db, settings.web_origin),
            "emails": await _until_empty(
                lambda: email_outbox.send_due(db, email), email_outbox.BATCH_SIZE, deadline
            ),
            "media": await recordings.expire_due(db, r2, settings),
            "sessions": await sessions.end_stale(db, livekit),
            "phones": await push.check_receipts(db, phones),
        }
    return run.result
