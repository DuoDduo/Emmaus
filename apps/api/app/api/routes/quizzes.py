from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import Db, OrgLeader, OrgMember, get_current_user
from app.schemas.quiz import (
    AnswerReceipt,
    AnswerSubmit,
    LeaderboardEntry,
    PublicQuestion,
    QuizCreate,
    QuizDetail,
    QuizSummary,
)
from app.services import quizzes as service

router = APIRouter(
    prefix="/orgs/{org_slug}/quizzes",
    tags=["Quizzes"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[QuizDetail])
async def list_quizzes(
    session_id: Annotated[UUID, Query(alias="sessionId")], ctx: OrgLeader, db: Db
):
    """A session's quizzes with questions and answers (leaders)."""
    return await service.list_session_quizzes(db, ctx.org_id, session_id)


@router.post("", response_model=QuizSummary, status_code=201)
async def create_quiz(body: QuizCreate, ctx: OrgLeader, db: Db):
    """Create a draft quiz with its questions (leaders)."""
    return await service.create_quiz(db, ctx.org_id, body, ctx.user.id)


@router.post("/questions/{question_id}/open", response_model=PublicQuestion)
async def open_question(question_id: UUID, ctx: OrgLeader, db: Db):
    """Start the clock on a question (leaders)."""
    return await service.open_question(db, ctx.org_id, question_id)


@router.post("/questions/{question_id}/answers", response_model=AnswerReceipt, status_code=201)
async def submit_answer(question_id: UUID, body: AnswerSubmit, ctx: OrgMember, db: Db):
    return await service.submit_answer(db, ctx.org_id, question_id, ctx.user.id, body.choice_index)


@router.post("/{quiz_id}/close", status_code=204)
async def close_quiz(quiz_id: UUID, ctx: OrgLeader, db: Db) -> None:
    """End the quiz so members can see the results (leaders)."""
    await service.close_quiz(db, ctx.org_id, quiz_id)


@router.get("/{quiz_id}/results", response_model=list[LeaderboardEntry])
async def get_results(quiz_id: UUID, ctx: OrgMember, db: Db):
    """The top 10."""
    return await service.get_leaderboard(db, ctx.org_id, quiz_id, ctx.at_least("leader"))
