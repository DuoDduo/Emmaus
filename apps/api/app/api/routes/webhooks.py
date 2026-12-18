"""LiveKit tells us when rooms open and close and when recordings finish.

There is no member sign-in here: a call is trusted only if LiveKit's
signature in the Authorization header checks out.
"""

from typing import Annotated

from fastapi import APIRouter, Header, Request

from app.api.deps import AppSettings, Db
from app.clients.livekit import create_webhook_receiver
from app.core.errors import AppError
from app.services.recordings import handle_egress_ended
from app.services.sessions import set_status_by_room

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.post("/livekit")
async def livekit_webhook(
    request: Request,
    db: Db,
    settings: AppSettings,
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, bool]:
    body = (await request.body()).decode()
    try:
        event = create_webhook_receiver(settings).receive(body, authorization or "")
    except Exception as exc:
        raise AppError(401, "Invalid webhook signature") from exc

    room_name = event.room.name if event.HasField("room") else None

    if event.event == "room_started" and room_name:
        await set_status_by_room(db, room_name, "live")
    elif event.event == "room_finished" and room_name:
        await set_status_by_room(db, room_name, "ended")
    elif event.event == "egress_ended" and event.HasField("egress_info"):
        await handle_egress_ended(db, event.egress_info)
    # Other events (participant joined, track published...) are not needed yet.

    return {"received": True}
