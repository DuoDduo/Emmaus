"""Background jobs, run by a scheduler instead of always-on workers.

Vercel Cron calls these with GET and `Authorization: Bearer <CRON_SECRET>`; any
other scheduler may use POST with the same header. The database is the queue,
so running a job twice at once, or late, is safe.
"""

from fastapi import APIRouter, Depends

from app.api.deps import R2, AppSettings, Db, Email, LiveKit, Push, require_cron
from app.services import email_outbox, push, recordings, reminders, sessions
from app.services.platform import track_run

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


@router.api_route("/tick", methods=["GET", "POST"])
async def tick(
    db: Db, email: Email, r2: R2, settings: AppSettings, livekit: LiveKit, phones: Push
) -> dict[str, dict[str, int]]:
    """Every job in order (reminders first, so their emails go out in the same run)."""
    async with track_run(db, "tick") as run:
        run.result = {
            "reminders": await reminders.deliver_due(db, settings.web_origin, push=phones),
            "emails": await email_outbox.send_due(db, email),
            "media": await recordings.expire_due(db, r2, settings),
            "sessions": await sessions.end_stale(db, livekit),
            "phones": await push.check_receipts(db, phones),
        }
    return run.result
