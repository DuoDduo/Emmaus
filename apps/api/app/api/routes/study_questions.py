"""The question box for one session: members ask and vote; leaders mark answered or hide.

Guests use the same box through the share-link routes (session_links.py).
"""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import Db, OrgLeader, OrgMember, get_current_user
from app.schemas.study_question import (
    StudyQuestion,
    StudyQuestionCreate,
    StudyQuestionUpdate,
    StudyQuestionVote,
)
from app.services import study_questions as service
from app.services.sessions import get_session_row

router = APIRouter(
    prefix="/orgs/{org_slug}/sessions/{session_id}/questions",
    tags=["Question box"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[StudyQuestion])
async def list_questions(session_id: UUID, ctx: OrgMember, db: Db):
    """Open questions first, most wanted first. Leaders also see hidden ones."""
    await get_session_row(db, ctx.org_id, session_id)
    return await service.list_questions(
        db, ctx.org_id, session_id, str(ctx.user.id), ctx.at_least("leader")
    )


@router.post("", response_model=StudyQuestion, status_code=201)
async def ask(session_id: UUID, body: StudyQuestionCreate, ctx: OrgMember, db: Db):
    """Send a question for whoever leads the study, with your name or without it."""
    session = await get_session_row(db, ctx.org_id, session_id)
    return await service.ask(
        db, ctx.org_id, session, body, profile_id=ctx.user.id, name=ctx.user.display_name
    )


@router.put("/{question_id}/vote", response_model=StudyQuestion)
async def vote(
    session_id: UUID, question_id: UUID, body: StudyQuestionVote, ctx: OrgMember, db: Db
):
    """Want a question answered too, or take the vote back."""
    return await service.vote(
        db, ctx.org_id, session_id, question_id, str(ctx.user.id), body.voted
    )


@router.patch("/{question_id}", response_model=StudyQuestion)
async def set_status(
    session_id: UUID, question_id: UUID, body: StudyQuestionUpdate, ctx: OrgLeader, db: Db
):
    """Leaders: answered, hidden, or open again."""
    return await service.set_status(
        db, ctx.org_id, session_id, question_id, body.status, ctx.user.id
    )


@router.delete("/{question_id}", status_code=204)
async def remove_own(session_id: UUID, question_id: UUID, ctx: OrgMember, db: Db) -> None:
    """Take back your own question while it is still open."""
    await service.remove_own(db, ctx.org_id, session_id, question_id, str(ctx.user.id))
