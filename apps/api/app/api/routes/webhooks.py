"""LiveKit tells us when rooms open and close and when recordings finish.

There is no member sign-in here: a call is trusted only if LiveKit's
signature in the Authorization header checks out.
"""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Header, Request

from app.api.deps import AppSettings, Db, LiveKit, Push
from app.clients.livekit import create_webhook_receiver
from app.core.errors import AppError
from app.services import attendance, live_notices, live_room
from app.services.recordings import handle_egress_ended
from app.services.sessions import room_closed, set_status_by_room

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.post("/livekit")
async def livekit_webhook(
    request: Request,
    db: Db,
    settings: AppSettings,
    background: BackgroundTasks,
    push: Push,
    livekit: LiveKit,
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    body = (await request.body()).decode()
    try:
        event = create_webhook_receiver(settings).receive(body, authorization or "")
    except Exception as exc:
        raise AppError(401, "Invalid webhook signature") from exc

    room_name = event.room.name if event.HasField("room") else None

    if event.event == "room_started" and room_name:
        # Usually a leader made it live already; if not (members entered first), the
        # church still hears that it has started.
        started = await set_status_by_room(db, room_name, "live")
        if started:
            background.add_task(
                live_notices.notify_live, db, started, None, settings.web_origin, push
            )
    elif event.event == "room_finished" and room_name:
        # An empty room does not end the session by itself: see room_closed.
        await room_closed(db, room_name)
    elif event.event == "egress_ended" and event.HasField("egress_info"):
        await handle_egress_ended(db, event.egress_info)
    elif event.event in ("participant_joined", "participant_left") and room_name:
        # Identities are profile ids or guests' ids. created_at is unix seconds.
        who = event.participant.identity
        at = datetime.fromtimestamp(event.created_at or datetime.now(UTC).timestamp(), UTC)
        if event.event == "participant_left":
            await attendance.record_leave(db, room_name, who, at)
        elif not await live_room.turn_away_if_not_allowed(db, livekit, room_name, who):
            await attendance.record_join(db, room_name, who, at)
    # Other events (track published...) are not needed.

    return {"received": True}
