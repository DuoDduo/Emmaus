"""Recording meetings with LiveKit Egress and playing them back from R2."""

import time
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.clients.storage import recording_upload_target, signed_playback_url
from app.core.config import Settings
from app.core.constants import PLAYBACK_URL_TTL_SECONDS, UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.schemas.recording import PlaybackLink, Recording
from app.services import entitlements
from app.services.sessions import get_session_row

COLUMNS = "id, session_id, status, duration_seconds, started_at, ended_at, sessions(title)"


def _to_recording(row: dict[str, Any]) -> Recording:
    title = (row.get("sessions") or {}).get("title", "Untitled session")
    return Recording.model_validate({**row, "session_title": title})


async def _fetch(db: AsyncClient, org_id: UUID, recording_id: str) -> Recording:
    result = await (
        db.table("recordings")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("id", recording_id)
        .execute()
    )
    return _to_recording(result.data[0])


async def list_recordings(
    db: AsyncClient, org_id: UUID, viewer_is_leader: bool, session_id: UUID | None = None
) -> list[Recording]:
    """Newest first. Members only see finished recordings; leaders see all."""
    query = (
        db.table("recordings")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .order("started_at", desc=True)
        .limit(50)
    )
    if not viewer_is_leader:
        query = query.eq("status", "ready")
    if session_id:
        query = query.eq("session_id", str(session_id))
    result = await query.execute()
    return [_to_recording(row) for row in result.data]


async def start_recording(
    db: AsyncClient,
    livekit: api.LiveKitAPI,
    settings: Settings,
    org_id: UUID,
    session_id: UUID,
    started_by: UUID,
) -> Recording:
    """Records a live session into one MP4 that LiveKit uploads straight to R2."""
    if not settings.recordings_enabled:
        raise AppError(503, "Recording is not set up yet. Add the R2 keys to the API.")
    await entitlements.require_feature(db, org_id, "recording", "Recording")
    session = await get_session_row(db, org_id, session_id)
    if session["status"] != "live":
        raise AppError(409, "You can record only while the session is live")

    # Keys are grouped by church, so a church's files can be listed or removed together.
    storage_key = f"recordings/{org_id}/{session_id}/{int(time.time() * 1000)}.mp4"
    request = api.RoomCompositeEgressRequest(
        room_name=session["room_name"],
        layout="speaker",
        file_outputs=[
            api.EncodedFileOutput(filepath=storage_key, s3=recording_upload_target(settings))
        ],
    )
    egress = await livekit.egress.start_room_composite_egress(request)

    row = {
        "org_id": str(org_id),
        "session_id": str(session_id),
        "egress_id": egress.egress_id,
        "storage_key": storage_key,
        "started_by": str(started_by),
    }
    try:
        result = await db.table("recordings").insert(row).execute()
    except APIError as exc:
        # Never leave a recording running that the database does not know about.
        await livekit.egress.stop_egress(api.StopEgressRequest(egress_id=egress.egress_id))
        if exc.code == UNIQUE_VIOLATION:
            raise AppError(409, "This session is already being recorded") from exc
        raise
    return await _fetch(db, org_id, result.data[0]["id"])


async def stop_recording(
    db: AsyncClient, livekit: api.LiveKitAPI, org_id: UUID, recording_id: UUID
) -> None:
    """Stops a recording. It becomes "ready" when LiveKit reports the upload finished."""
    result = await (
        db.table("recordings")
        .select("egress_id, status")
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )
    if not result.data or not result.data[0]["egress_id"]:
        raise not_found("Recording")
    if result.data[0]["status"] != "recording":
        raise AppError(409, "This recording has already stopped")

    await livekit.egress.stop_egress(api.StopEgressRequest(egress_id=result.data[0]["egress_id"]))
    update = {"status": "processing", "ended_at": datetime.now(UTC).isoformat()}
    await (
        db.table("recordings")
        .update(update)
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )


async def handle_egress_ended(db: AsyncClient, info: api.EgressInfo) -> None:
    """Called from the LiveKit webhook once the MP4 is uploaded, or the job failed.

    Egress ids are unique across all churches, so no org filter is needed.
    """
    file = info.file_results[0] if info.file_results else None
    succeeded = info.status == api.EgressStatus.EGRESS_COMPLETE and file is not None

    update = {
        "status": "ready" if succeeded else "failed",
        # LiveKit reports duration in nanoseconds.
        "duration_seconds": round(file.duration / 1e9) if file else None,
        "size_bytes": file.size if file else None,
    }
    await db.table("recordings").update(update).eq("egress_id", info.egress_id).execute()


async def get_playback_link(
    db: AsyncClient, r2: Any, settings: Settings, org_id: UUID, recording_id: UUID
) -> PlaybackLink:
    """A one-hour private link to watch a finished recording of this church."""
    if r2 is None:
        raise AppError(503, "Recording storage is not set up yet")
    result = await (
        db.table("recordings")
        .select("storage_key, status")
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )
    if not result.data or result.data[0]["status"] != "ready":
        raise not_found("Recording")

    url = signed_playback_url(r2, settings.r2_bucket, result.data[0]["storage_key"])
    expires_at = datetime.now(UTC) + timedelta(seconds=PLAYBACK_URL_TTL_SECONDS)
    return PlaybackLink(url=url, expires_at=expires_at)
