from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import R2, AppSettings, CurrentUser, Db, Leader, LiveKit, get_current_user
from app.schemas.recording import PlaybackLink, Recording, RecordingStart
from app.services import recordings as service

# Sign-in is checked first, before any other dependency runs.
router = APIRouter(
    prefix="/recordings", tags=["Recordings"], dependencies=[Depends(get_current_user)]
)


@router.get("", response_model=list[Recording])
async def list_recordings(
    db: Db,
    user: CurrentUser,
    session_id: Annotated[UUID | None, Query(alias="sessionId")] = None,
):
    """The library. Members see only finished recordings."""
    return await service.list_recordings(db, user.is_leader, session_id)


@router.post("", response_model=Recording, status_code=201)
async def start_recording(
    body: RecordingStart, db: Db, livekit: LiveKit, settings: AppSettings, leader: Leader
):
    """Start recording a live session (leaders)."""
    return await service.start_recording(db, livekit, settings, body.session_id, leader.id)


@router.post("/{recording_id}/stop", status_code=204)
async def stop_recording(recording_id: UUID, db: Db, livekit: LiveKit, _leader: Leader) -> None:
    await service.stop_recording(db, livekit, recording_id)


@router.get("/{recording_id}/playback", response_model=PlaybackLink)
async def get_playback(
    recording_id: UUID, db: Db, r2: R2, settings: AppSettings, _user: CurrentUser
):
    """A private link that expires in 1 hour."""
    return await service.get_playback_link(db, r2, settings, recording_id)
