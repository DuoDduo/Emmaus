from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import Bible, Db, OrgMember, get_current_user
from app.schemas.bible import BiblePassage
from app.services import bible as service

router = APIRouter(
    prefix="/orgs/{org_slug}/bible",
    tags=["Bible"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/passage", response_model=BiblePassage)
async def get_passage(
    ctx: OrgMember,
    db: Db,
    provider: Bible,
    ref: Annotated[str, Query(min_length=2, max_length=60)],
):
    """The text of a passage, e.g. ?ref=Luke 24:13-35, for members of this church."""
    return await service.get_passage(db, provider, ref)
