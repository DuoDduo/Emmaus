"""The media library: live recordings (LiveKit Egress to R2), uploaded files, series,
chapters and private playback links.

Members see only finished, published items. Leaders see and manage everything of
their church. Files live in R2 under a per-church prefix.
"""

import re
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from livekit import api
from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.clients.storage import (
    delete_file,
    recording_upload_target,
    signed_playback_url,
    signed_upload_url,
    stored_size,
)
from app.core.config import Settings
from app.core.constants import (
    PLAYBACK_URL_TTL_SECONDS,
    UNIQUE_VIOLATION,
    UPLOAD_URL_TTL_SECONDS,
)
from app.core.errors import AppError, not_found
from app.core.rows import all_rows
from app.schemas.recording import (
    Chapter,
    ChapterCreate,
    PlaybackLink,
    Recording,
    RecordingDetail,
    RecordingUpdate,
    Series,
    SeriesWrite,
    UploadStart,
    UploadTicket,
)
from app.services import audit, entitlements
from app.services.sessions import get_session_row

COLUMNS = (
    "id, session_id, title, description, speaker, series_id, published, source, "
    "content_type, status, duration_seconds, size_bytes, started_at, ended_at, "
    "sessions(title), media_series(title)"
)
GB = 1024**3


def _expires_at(row: dict[str, Any], keep: int | None) -> str | None:
    if keep is None or row.get("status") == "recording" or not row.get("started_at"):
        return None
    started = datetime.fromisoformat(str(row["started_at"]).replace("Z", "+00:00"))
    return (started + timedelta(days=keep)).isoformat()


async def _keep(db: AsyncClient, org_id: UUID | str) -> int | None:
    return await entitlements.media_keep_days(db, org_id)


def _to_recording(row: dict[str, Any], keep: int | None = None) -> Recording:
    session_title = (row.get("sessions") or {}).get("title")
    return Recording.model_validate(
        {
            **row,
            "expires_at": _expires_at(row, keep),
            "session_title": session_title,
            "title": row.get("title") or session_title or "Untitled recording",
            "series_title": (row.get("media_series") or {}).get("title"),
            "published": row.get("published", True),
            "source": row.get("source") or "live",
        }
    )


def _visible(row: dict[str, Any], viewer_is_leader: bool) -> bool:
    return viewer_is_leader or (row["status"] == "ready" and row.get("published", True))


async def _row(db: AsyncClient, org_id: UUID, recording_id: UUID | str) -> dict[str, Any]:
    result = await (
        db.table("recordings")
        .select(COLUMNS + ", storage_key, egress_id")
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )
    if not result.data:
        raise not_found("Recording")
    return result.data[0]


async def _fetch(db: AsyncClient, org_id: UUID, recording_id: str) -> Recording:
    return _to_recording(await _row(db, org_id, recording_id))


async def _require_series(db: AsyncClient, org_id: UUID, series_id: UUID | None) -> None:
    if series_id is None:
        return
    result = await (
        db.table("media_series")
        .select("id")
        .eq("org_id", str(org_id))
        .eq("id", str(series_id))
        .execute()
    )
    if not result.data:
        raise not_found("Series")


# --- Reading -------------------------------------------------------------------------------


async def list_recordings(
    db: AsyncClient,
    org_id: UUID,
    viewer_is_leader: bool,
    session_id: UUID | None = None,
    series_id: UUID | None = None,
) -> list[Recording]:
    """Newest first. Members only see finished, published items; leaders see all."""
    query = (
        db.table("recordings")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .order("started_at", desc=True)
        .limit(100)
    )
    if not viewer_is_leader:
        query = query.eq("status", "ready").eq("published", True)
    if session_id:
        query = query.eq("session_id", str(session_id))
    if series_id:
        query = query.eq("series_id", str(series_id))
    result = await query.execute()
    keep = await _keep(db, org_id)
    return [_to_recording(row, keep) for row in result.data]


async def get_recording(
    db: AsyncClient, org_id: UUID, recording_id: UUID, viewer_is_leader: bool
) -> RecordingDetail:
    row = await _row(db, org_id, recording_id)
    if not _visible(row, viewer_is_leader):
        raise not_found("Recording")
    chapters = await (
        db.table("recording_chapters")
        .select("id, title, start_seconds")
        .eq("recording_id", str(recording_id))
        .order("start_seconds")
        .execute()
    )
    return RecordingDetail.model_validate(
        {
            **_to_recording(row, await _keep(db, org_id)).model_dump(),
            "chapters": [Chapter.model_validate(c) for c in chapters.data],
        }
    )


# --- Live recording ------------------------------------------------------------------------


# Recordings are kept small so a church's storage lasts (the Free plan has 2 GB):
# - voice sessions record sound only, AAC at 64 kbps (about 30 MB an hour);
# - Bible studies and livestreams stay 720p, so shared screens and scripture stay
#   readable, at 15 frames a second and 1.1 Mbps (about 0.55 GB an hour, against about
#   1.4 GB at LiveKit's default 720p, 30 frames a second, 3 Mbps).
AUDIO_KBPS = 64
VIDEO_KBPS = 1100
VIDEO_FPS = 15


def recording_content_type(session: dict[str, Any]) -> str:
    return "audio/mp4" if session["kind"] == "voice" else "video/mp4"


def egress_request(
    session: dict[str, Any], storage_key: str, upload: Any
) -> api.RoomCompositeEgressRequest:
    """What LiveKit records for this session, and how small (see the sizes above)."""
    output = api.EncodedFileOutput(
        file_type=api.EncodedFileType.MP4, filepath=storage_key, s3=upload
    )
    if session["kind"] == "voice":
        return api.RoomCompositeEgressRequest(
            room_name=session["room_name"],
            audio_only=True,
            file_outputs=[output],
            advanced=api.EncodingOptions(audio_codec=api.AudioCodec.AAC, audio_bitrate=AUDIO_KBPS),
        )
    return api.RoomCompositeEgressRequest(
        room_name=session["room_name"],
        layout="speaker",
        file_outputs=[output],
        advanced=api.EncodingOptions(
            width=1280,
            height=720,
            framerate=VIDEO_FPS,
            video_codec=api.VideoCodec.H264_MAIN,
            video_bitrate=VIDEO_KBPS,
            key_frame_interval=4,
            audio_codec=api.AudioCodec.AAC,
            audio_bitrate=AUDIO_KBPS,
        ),
    )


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
    await _require_storage(db, org_id, 1)  # its size is not known yet: only refuse when full

    # Keys are grouped by church, so a church's files can be listed or removed together.
    storage_key = f"recordings/{org_id}/{session_id}/{int(time.time() * 1000)}.mp4"
    request = egress_request(session, storage_key, recording_upload_target(settings))
    egress = await livekit.egress.start_room_composite_egress(request)

    row = {
        "org_id": str(org_id),
        "session_id": str(session_id),
        "egress_id": egress.egress_id,
        "storage_key": storage_key,
        "started_by": str(started_by),
        "content_type": recording_content_type(session),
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
    row = await _row(db, org_id, recording_id)
    if not row.get("egress_id"):
        raise not_found("Recording")
    if row["status"] != "recording":
        raise AppError(409, "This recording has already stopped")

    await livekit.egress.stop_egress(api.StopEgressRequest(egress_id=row["egress_id"]))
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


# --- Uploads -------------------------------------------------------------------------------


def _safe_name(file_name: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", file_name).strip("-.")
    return stem[-80:] or "file"


async def _require_storage(db: AsyncClient, org_id: UUID, extra_bytes: int) -> None:
    """Refuses with 403 when the file would take the church past its plan's storage."""
    limit_gb = (await entitlements.plan_limits(db, org_id)).get("storage_gb")
    if limit_gb is None:
        return
    files = await all_rows(
        lambda: db.table("recordings").select("size_bytes").eq("org_id", str(org_id)), "id"
    )
    used = sum(row.get("size_bytes") or 0 for row in files)
    if used + extra_bytes > limit_gb * GB:
        raise AppError(
            403,
            f"Your church's plan includes {limit_gb} GB of media storage. "
            "Delete recordings you no longer need, or upgrade for more.",
        )


async def start_upload(
    db: AsyncClient,
    r2: Any,
    settings: Settings,
    org_id: UUID,
    actor_id: UUID,
    data: UploadStart,
) -> UploadTicket:
    """Creates the library item and a private link the browser uploads the file to."""
    if r2 is None:
        raise AppError(503, "Media storage is not set up yet. Add the R2 keys to the API.")
    await entitlements.require_feature(db, org_id, "recording", "Media storage")
    await _require_storage(db, org_id, data.size_bytes)
    await _require_series(db, org_id, data.series_id)

    storage_key = f"uploads/{org_id}/{uuid.uuid4()}/{_safe_name(data.file_name)}"
    row = {
        "org_id": str(org_id),
        "source": "upload",
        "status": "processing",
        "storage_key": storage_key,
        "content_type": data.content_type,
        "title": data.title,
        "speaker": data.speaker,
        "description": data.description,
        "series_id": str(data.series_id) if data.series_id else None,
        "published": data.published,
        "started_by": str(actor_id),
    }
    result = await db.table("recordings").insert(row).execute()
    url = signed_upload_url(r2, settings.r2_bucket, storage_key, data.content_type)
    return UploadTicket(
        recording=await _fetch(db, org_id, result.data[0]["id"]),
        upload_url=url,
        expires_at=datetime.now(UTC) + timedelta(seconds=UPLOAD_URL_TTL_SECONDS),
    )


async def complete_upload(
    db: AsyncClient, r2: Any, settings: Settings, org_id: UUID, actor_id: UUID, recording_id: UUID
) -> Recording:
    """Checks the file really is in storage, then makes the item ready."""
    if r2 is None:
        raise AppError(503, "Media storage is not set up yet")
    row = await _row(db, org_id, recording_id)
    if row.get("source") != "upload" or row["status"] != "processing":
        raise AppError(409, "This item is not waiting for an upload")
    size = await stored_size(r2, settings.r2_bucket, row["storage_key"])
    if size is None:
        raise AppError(409, "The file has not finished uploading yet")
    try:
        # The size asked about at the start was only what the browser said it would send.
        await _require_storage(db, org_id, size)
    except AppError:
        await delete_file(r2, settings.r2_bucket, row["storage_key"])
        await (
            db.table("recordings")
            .delete()
            .eq("org_id", str(org_id))
            .eq("id", str(recording_id))
            .execute()
        )
        raise
    update = {"status": "ready", "size_bytes": size, "ended_at": datetime.now(UTC).isoformat()}
    await (
        db.table("recordings")
        .update(update)
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action="media.uploaded",
        target_type="recording",
        target_id=recording_id,
        metadata={"title": row.get("title"), "size_bytes": size},
    )
    return await _fetch(db, org_id, str(recording_id))


# --- Editing -------------------------------------------------------------------------------


async def update_recording(
    db: AsyncClient, org_id: UUID, actor_id: UUID, recording_id: UUID, data: RecordingUpdate
) -> Recording:
    await _row(db, org_id, recording_id)
    changes = data.model_dump(exclude_unset=True)
    if "series_id" in changes:
        await _require_series(db, org_id, data.series_id)
        changes["series_id"] = str(data.series_id) if data.series_id else None
    for required in ("title", "published"):
        if required in changes and changes[required] is None:
            changes.pop(required)
    if changes:
        await (
            db.table("recordings")
            .update(changes)
            .eq("org_id", str(org_id))
            .eq("id", str(recording_id))
            .execute()
        )
        await audit.record(
            db,
            org_id=org_id,
            actor_id=actor_id,
            action="media.updated",
            target_type="recording",
            target_id=recording_id,
            metadata={"fields": sorted(changes)},
        )
    return await _fetch(db, org_id, str(recording_id))


async def delete_recording(
    db: AsyncClient, r2: Any, settings: Settings, org_id: UUID, actor_id: UUID, recording_id: UUID
) -> None:
    """Deletes the file from storage first, then the library item."""
    row = await _row(db, org_id, recording_id)
    if row["status"] == "recording":
        raise AppError(409, "Stop the recording before deleting it")
    if row.get("storage_key"):
        if r2 is None:
            raise AppError(503, "Media storage is not set up, so the file cannot be deleted")
        try:
            await delete_file(r2, settings.r2_bucket, row["storage_key"])
        except Exception as exc:
            raise AppError(502, "The file could not be deleted. Try again.") from exc
    await (
        db.table("recordings")
        .delete()
        .eq("org_id", str(org_id))
        .eq("id", str(recording_id))
        .execute()
    )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action="media.deleted",
        target_type="recording",
        target_id=recording_id,
        metadata={"title": _to_recording(row).title},
    )


async def add_chapter(
    db: AsyncClient, org_id: UUID, recording_id: UUID, data: ChapterCreate
) -> Chapter:
    row = await _row(db, org_id, recording_id)
    if row.get("duration_seconds") and data.start_seconds > row["duration_seconds"]:
        raise AppError(422, "That time is after the end of the recording")
    existing = await (
        db.table("recording_chapters")
        .select("id")
        .eq("recording_id", str(recording_id))
        .eq("start_seconds", data.start_seconds)
        .execute()
    )
    if existing.data:
        raise AppError(409, "A chapter already starts at that time")
    chapter = {
        "recording_id": str(recording_id),
        "title": data.title,
        "start_seconds": data.start_seconds,
    }
    result = await db.table("recording_chapters").insert(chapter).execute()
    return Chapter.model_validate(result.data[0])


async def delete_chapter(
    db: AsyncClient, org_id: UUID, recording_id: UUID, chapter_id: UUID
) -> None:
    await _row(db, org_id, recording_id)
    result = await (
        db.table("recording_chapters")
        .delete()
        .eq("recording_id", str(recording_id))
        .eq("id", str(chapter_id))
        .execute()
    )
    if not result.data:
        raise not_found("Chapter")


# --- Playback ------------------------------------------------------------------------------


async def get_playback_link(
    db: AsyncClient,
    r2: Any,
    settings: Settings,
    org_id: UUID,
    recording_id: UUID,
    viewer_is_leader: bool = False,
    download: bool = False,
) -> PlaybackLink:
    """A one-hour private link to watch or hear a finished item of this church, or, with
    `download`, to save the file (any member can keep a copy)."""
    if r2 is None:
        raise AppError(503, "Recording storage is not set up yet")
    row = await _row(db, org_id, recording_id)
    if row["status"] != "ready" or not _visible(row, viewer_is_leader):
        raise not_found("Recording")

    # LiveKit saves sound as MP4 too, which phones and computers take for a video.
    url = signed_playback_url(
        r2,
        settings.r2_bucket,
        row["storage_key"],
        download_file_name(row) if download else None,
        row["content_type"] if _is_sound(row) else None,
    )
    expires_at = datetime.now(UTC) + timedelta(seconds=PLAYBACK_URL_TTL_SECONDS)
    return PlaybackLink(url=url, expires_at=expires_at)


def _is_sound(row: dict[str, Any]) -> bool:
    return str(row.get("content_type") or "").startswith("audio/")


def download_file_name(row: dict[str, Any]) -> str:
    """ "Friday Bible study 2026-12-18.mp4": the title and day, safe for any computer.
    Sound in an MP4 file is named .m4a, so it opens in a music player, not a video one."""
    title = row.get("title") or (row.get("sessions") or {}).get("title") or "Recording"
    day = str(row.get("started_at") or "")[:10]
    extension = row["storage_key"].rsplit(".", 1)[-1] if "." in row["storage_key"] else "mp4"
    if extension == "mp4" and _is_sound(row):
        extension = "m4a"
    words = re.sub(r"[^A-Za-z0-9 ._-]+", "", f"{title} {day}").strip() or "Recording"
    return f"{words[:80]}.{extension}"


# --- Series --------------------------------------------------------------------------------


async def list_series(db: AsyncClient, org_id: UUID, viewer_is_leader: bool) -> list[Series]:
    result = await (
        db.table("media_series")
        .select("id, title, description")
        .eq("org_id", str(org_id))
        .order("title")
        .execute()
    )
    counts: dict[str, int] = {}
    for item in await list_recordings(db, org_id, viewer_is_leader):
        if item.series_id:
            counts[str(item.series_id)] = counts.get(str(item.series_id), 0) + 1
    return [
        Series.model_validate({**row, "item_count": counts.get(str(row["id"]), 0)})
        for row in result.data
    ]


async def _series_row(db: AsyncClient, org_id: UUID, series_id: UUID) -> dict[str, Any]:
    result = await (
        db.table("media_series")
        .select("id, title, description")
        .eq("org_id", str(org_id))
        .eq("id", str(series_id))
        .execute()
    )
    if not result.data:
        raise not_found("Series")
    return result.data[0]


async def _require_unique_title(
    db: AsyncClient, org_id: UUID, title: str, except_id: UUID | None = None
) -> None:
    result = await db.table("media_series").select("id, title").eq("org_id", str(org_id)).execute()
    for row in result.data:
        if row["title"].lower() == title.lower() and str(row["id"]) != str(except_id):
            raise AppError(409, "A series with that title already exists")


async def create_series(
    db: AsyncClient, org_id: UUID, actor_id: UUID, data: SeriesWrite
) -> Series:
    await _require_unique_title(db, org_id, data.title)
    row = {"org_id": str(org_id), "title": data.title, "description": data.description}
    result = await db.table("media_series").insert(row).execute()
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action="series.created",
        target_type="series",
        target_id=result.data[0]["id"],
        metadata={"title": data.title},
    )
    return Series.model_validate(result.data[0])


async def update_series(
    db: AsyncClient, org_id: UUID, series_id: UUID, data: SeriesWrite
) -> Series:
    await _series_row(db, org_id, series_id)
    await _require_unique_title(db, org_id, data.title, except_id=series_id)
    result = await (
        db.table("media_series")
        .update({"title": data.title, "description": data.description})
        .eq("org_id", str(org_id))
        .eq("id", str(series_id))
        .execute()
    )
    return Series.model_validate(result.data[0])


async def delete_series(db: AsyncClient, org_id: UUID, actor_id: UUID, series_id: UUID) -> None:
    """Items in the series stay in the library, outside any series."""
    row = await _series_row(db, org_id, series_id)
    await (
        db.table("recordings")
        .update({"series_id": None})
        .eq("org_id", str(org_id))
        .eq("series_id", str(series_id))
        .execute()
    )
    await (
        db.table("media_series")
        .delete()
        .eq("org_id", str(org_id))
        .eq("id", str(series_id))
        .execute()
    )
    await audit.record(
        db,
        org_id=org_id,
        actor_id=actor_id,
        action="series.deleted",
        target_type="series",
        target_id=series_id,
        metadata={"title": row["title"]},
    )


# --- Keeping the library small ---------------------------------------------------------------


async def expire_due(
    db: AsyncClient, r2: Any, settings: Settings, now: datetime | None = None
) -> dict[str, int]:
    """Deletes library items older than their church's plan keeps them (7 days on Free):
    the file first, then the item. An item whose file cannot be deleted stays for the
    next run. Safe to run often: each run only looks at items past the shortest limit."""
    now = now or datetime.now(UTC)
    plans = await db.table("plans").select("limits").execute()
    limits = [entitlements.keep_days(row.get("limits") or {}) for row in plans.data]
    limits.append(entitlements.keep_days(entitlements.FALLBACK_LIMITS))
    shortest = min((days for days in limits if days), default=None)
    if shortest is None:
        return {"deleted": 0, "failed": 0}

    cutoff = (now - timedelta(days=shortest)).isoformat()
    result = await (
        db.table("recordings")
        .select("id, org_id, status, storage_key, started_at, title")
        .lt("started_at", cutoff)
        .neq("status", "recording")
        .order("started_at")
        .limit(200)
        .execute()
    )
    keep_by_org: dict[str, int | None] = {}
    deleted = failed = 0
    for row in result.data:
        org_id = str(row["org_id"])
        if org_id not in keep_by_org:
            keep_by_org[org_id] = await _keep(db, org_id)
        expires = _expires_at(row, keep_by_org[org_id])
        if expires is None or datetime.fromisoformat(expires) > now:
            continue
        if row.get("storage_key"):
            if r2 is None:
                failed += 1
                continue
            try:
                await delete_file(r2, settings.r2_bucket, row["storage_key"])
            except Exception:
                failed += 1
                continue
        await db.table("recordings").delete().eq("id", str(row["id"])).execute()
        await audit.record(
            db,
            org_id=org_id,
            actor_id=None,
            action="media.expired",
            target_type="recording",
            target_id=row["id"],
            metadata={"title": row.get("title"), "kept_days": keep_by_org[org_id]},
        )
        deleted += 1
    return {"deleted": deleted, "failed": failed}
