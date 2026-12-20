from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import R2, AppSettings, Db, LiveKit, OrgLeader, OrgMember, get_current_user
from app.schemas.recording import PlaybackLink, Recording, RecordingStart
from app.services import recordings as service

router = APIRouter(
    prefix="/orgs/{org_slug}/recordings",
    tags=["Recordings"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[Recording])
async def list_recordings(
    ctx: OrgMember,
    db: Db,
    session_id: Annotated[UUID | None, Query(alias="sessionId")] = None,
):
    """The library. Members see only finished recordings."""
    return await service.list_recordings(db, ctx.org_id, ctx.at_least("leader"), session_id)


@router.post("", response_model=Recording, status_code=201)
async def start_recording(
    body: RecordingStart, ctx: OrgLeader, db: Db, livekit: LiveKit, settings: AppSettings
):
    """Start recording a live session (leaders, on a plan that includes recording)."""
    return await service.start_recording(
        db, livekit, settings, ctx.org_id, body.session_id, ctx.user.id
    )


@router.post("/{recording_id}/stop", status_code=204)
async def stop_recording(recording_id: UUID, ctx: OrgLeader, db: Db, livekit: LiveKit) -> None:
    await service.stop_recording(db, livekit, ctx.org_id, recording_id)


@router.get("/{recording_id}/playback", response_model=PlaybackLink)
async def get_playback(recording_id: UUID, ctx: OrgMember, db: Db, r2: R2, settings: AppSettings):
    """A private link that expires in 1 hour."""
    return await service.get_playback_link(db, r2, settings, ctx.org_id, recording_id)
