from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import R2, AppSettings, Db, LiveKit, OrgLeader, OrgMember, get_current_user
from app.schemas.recording import (
    Chapter,
    ChapterCreate,
    PlaybackLink,
    Recording,
    RecordingDetail,
    RecordingStart,
    RecordingUpdate,
    Series,
    SeriesWrite,
    UploadStart,
    UploadTicket,
)
from app.services import recordings as service

router = APIRouter(
    prefix="/orgs/{org_slug}/recordings",
    tags=["Media library"],
    dependencies=[Depends(get_current_user)],
)
series_router = APIRouter(
    prefix="/orgs/{org_slug}/series",
    tags=["Media library"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[Recording])
async def list_recordings(
    ctx: OrgMember,
    db: Db,
    session_id: Annotated[UUID | None, Query(alias="sessionId")] = None,
    series_id: Annotated[UUID | None, Query(alias="seriesId")] = None,
):
    """The library. Members see only finished, published items."""
    return await service.list_recordings(
        db, ctx.org_id, ctx.at_least("leader"), session_id, series_id
    )


@router.post("", response_model=Recording, status_code=201)
async def start_recording(
    body: RecordingStart, ctx: OrgLeader, db: Db, livekit: LiveKit, settings: AppSettings
):
    """Start recording a live session (leaders, on a plan that includes recording)."""
    return await service.start_recording(
        db, livekit, settings, ctx.org_id, body.session_id, ctx.user.id
    )


@router.post("/uploads", response_model=UploadTicket, status_code=201)
async def start_upload(body: UploadStart, ctx: OrgLeader, db: Db, r2: R2, settings: AppSettings):
    """Add a file to the library: PUT it to `uploadUrl`, then call complete."""
    return await service.start_upload(db, r2, settings, ctx.org_id, ctx.user.id, body)


@router.post("/{recording_id}/complete", response_model=Recording)
async def complete_upload(
    recording_id: UUID, ctx: OrgLeader, db: Db, r2: R2, settings: AppSettings
):
    return await service.complete_upload(db, r2, settings, ctx.org_id, ctx.user.id, recording_id)


@router.get("/{recording_id}", response_model=RecordingDetail)
async def get_recording(recording_id: UUID, ctx: OrgMember, db: Db):
    return await service.get_recording(db, ctx.org_id, recording_id, ctx.at_least("leader"))


@router.patch("/{recording_id}", response_model=Recording)
async def update_recording(recording_id: UUID, body: RecordingUpdate, ctx: OrgLeader, db: Db):
    """Title, speaker, description, series and whether members can see it."""
    return await service.update_recording(db, ctx.org_id, ctx.user.id, recording_id, body)


@router.delete("/{recording_id}", status_code=204)
async def delete_recording(
    recording_id: UUID, ctx: OrgLeader, db: Db, r2: R2, settings: AppSettings
) -> None:
    """Deletes the file from storage and the item from the library (audited)."""
    await service.delete_recording(db, r2, settings, ctx.org_id, ctx.user.id, recording_id)


@router.post("/{recording_id}/stop", status_code=204)
async def stop_recording(recording_id: UUID, ctx: OrgLeader, db: Db, livekit: LiveKit) -> None:
    await service.stop_recording(db, livekit, ctx.org_id, recording_id)


@router.get("/{recording_id}/playback", response_model=PlaybackLink)
async def get_playback(recording_id: UUID, ctx: OrgMember, db: Db, r2: R2, settings: AppSettings):
    """A private link that expires in 1 hour."""
    return await service.get_playback_link(
        db, r2, settings, ctx.org_id, recording_id, ctx.at_least("leader")
    )


@router.get("/{recording_id}/download", response_model=PlaybackLink)
async def get_download(recording_id: UUID, ctx: OrgMember, db: Db, r2: R2, settings: AppSettings):
    """A private link (1 hour) that saves the file, so members can keep their own copy
    before the plan's retention deletes it."""
    return await service.get_playback_link(
        db, r2, settings, ctx.org_id, recording_id, ctx.at_least("leader"), download=True
    )


@router.post("/{recording_id}/chapters", response_model=Chapter, status_code=201)
async def add_chapter(recording_id: UUID, body: ChapterCreate, ctx: OrgLeader, db: Db):
    return await service.add_chapter(db, ctx.org_id, recording_id, body)


@router.delete("/{recording_id}/chapters/{chapter_id}", status_code=204)
async def delete_chapter(recording_id: UUID, chapter_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await service.delete_chapter(db, ctx.org_id, recording_id, chapter_id)


@series_router.get("", response_model=list[Series])
async def list_series(ctx: OrgMember, db: Db):
    return await service.list_series(db, ctx.org_id, ctx.at_least("leader"))


@series_router.post("", response_model=Series, status_code=201)
async def create_series(body: SeriesWrite, ctx: OrgLeader, db: Db):
    return await service.create_series(db, ctx.org_id, ctx.user.id, body)


@series_router.patch("/{series_id}", response_model=Series)
async def update_series(series_id: UUID, body: SeriesWrite, ctx: OrgLeader, db: Db):
    return await service.update_series(db, ctx.org_id, series_id, body)


@series_router.delete("/{series_id}", status_code=204)
async def delete_series(series_id: UUID, ctx: OrgLeader, db: Db) -> None:
    """The series' items stay in the library."""
    await service.delete_series(db, ctx.org_id, ctx.user.id, series_id)
