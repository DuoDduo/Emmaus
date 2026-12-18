from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import CurrentUser, Db, Leader, get_current_user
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

# Sign-in is checked first, before any other dependency runs.
router = APIRouter(prefix="/quizzes", tags=["Quizzes"], dependencies=[Depends(get_current_user)])


@router.get("", response_model=list[QuizDetail])
async def list_quizzes(
    session_id: Annotated[UUID, Query(alias="sessionId")], db: Db, _leader: Leader
):
    """A session's quizzes with questions and answers (leaders)."""
    return await service.list_session_quizzes(db, session_id)


@router.post("", response_model=QuizSummary, status_code=201)
async def create_quiz(body: QuizCreate, db: Db, leader: Leader):
    """Create a draft quiz with its questions (leaders)."""
    return await service.create_quiz(db, body, leader.id)


@router.post("/questions/{question_id}/open", response_model=PublicQuestion)
async def open_question(question_id: UUID, db: Db, _leader: Leader):
    """Start the clock on a question (leaders)."""
    return await service.open_question(db, question_id)


@router.post("/questions/{question_id}/answers", response_model=AnswerReceipt, status_code=201)
async def submit_answer(question_id: UUID, body: AnswerSubmit, db: Db, user: CurrentUser):
    return await service.submit_answer(db, question_id, user.id, body.choice_index)


@router.post("/{quiz_id}/close", status_code=204)
async def close_quiz(quiz_id: UUID, db: Db, _leader: Leader) -> None:
    """End the quiz so members can see the results (leaders)."""
    await service.close_quiz(db, quiz_id)


@router.get("/{quiz_id}/results", response_model=list[LeaderboardEntry])
async def get_results(quiz_id: UUID, db: Db, user: CurrentUser):
    """The top 10."""
    return await service.get_leaderboard(db, quiz_id, user.is_leader)
