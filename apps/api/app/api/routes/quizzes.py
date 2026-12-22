from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import Db, OrgLeader, OrgMember, get_current_user
from app.schemas.quiz import (
    AnswerReceipt,
    AnswerSubmit,
    LeaderboardEntry,
    PublicQuestion,
    QuestionProgress,
    QuestionResults,
    QuizCreate,
    QuizDetail,
    QuizFromTemplate,
    QuizReport,
    QuizSummary,
    QuizTemplate,
    Standings,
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


@router.get("/templates", response_model=list[QuizTemplate])
async def list_templates(ctx: OrgLeader):
    """Ready-made Bible quizzes a leader can add to a session (leaders)."""
    return service.list_templates()


@router.post("/from-template", response_model=QuizSummary, status_code=201)
async def create_from_template(body: QuizFromTemplate, ctx: OrgLeader, db: Db):
    """Copy a ready-made quiz into a session as a draft (leaders)."""
    return await service.create_from_template(
        db, ctx.org_id, body.session_id, body.template_id, ctx.user.id
    )


@router.get("/questions/{question_id}/results", response_model=QuestionResults)
async def question_results(question_id: UUID, ctx: OrgMember, db: Db):
    """After a question's time is up: the right answer, how many picked each option,
    the top five so far and your own result."""
    return await service.question_results(
        db, ctx.org_id, question_id, ctx.user.id, ctx.at_least("leader")
    )


@router.get("/questions/{question_id}/progress", response_model=QuestionProgress)
async def question_progress(question_id: UUID, ctx: OrgLeader, db: Db):
    """How many have answered so far (leaders)."""
    return await service.question_progress(db, ctx.org_id, question_id)


@router.get("/{quiz_id}/standings", response_model=Standings)
async def standings(quiz_id: UUID, ctx: OrgMember, db: Db):
    """The final board, with your own place (members once the quiz has ended)."""
    return await service.standings(db, ctx.org_id, quiz_id, ctx.user.id, ctx.at_least("leader"))


@router.get("/{quiz_id}/report", response_model=QuizReport)
async def report(quiz_id: UUID, ctx: OrgMember, db: Db):
    """Who attempted, passed and missed, who didn't play, and a review of each question.
    Leaders see names; members see the review and their own result once it has ended."""
    return await service.report(db, ctx.org_id, quiz_id, ctx.user.id, ctx.at_least("leader"))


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
