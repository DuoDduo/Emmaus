"""Invitation links to join the Emmaus staff: anyone with the link can see what it is
for; the invited person signs in with the invited email and accepts it."""

from typing import Annotated

from fastapi import APIRouter, Path

from app.api.deps import CurrentUser, Db
from app.schemas.console import StaffInvitePreview
from app.services import staff_invites

router = APIRouter(prefix="/staff-invites", tags=["Staff console"])

Token = Annotated[str, Path(min_length=20, max_length=100)]


@router.get("/{token}", response_model=StaffInvitePreview)
async def preview_invite(token: Token, db: Db):
    """What the link is for. No sign-in needed; the email address is masked."""
    return await staff_invites.preview(db, token)


@router.post("/{token}/accept", status_code=204)
async def accept_invite(token: Token, user: CurrentUser, db: Db) -> None:
    """Join the staff. The console then asks for two-step sign-in."""
    await staff_invites.accept(db, token, user)
