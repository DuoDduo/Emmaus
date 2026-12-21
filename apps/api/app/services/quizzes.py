"""Live quizzes. Timing and scoring happen here, so nobody can change a score
from the browser. Every lookup is limited to one church."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.constants import UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.schemas.quiz import (
    AnswerReceipt,
    LeaderboardEntry,
    PublicQuestion,
    QuizCreate,
    QuizDetail,
    QuizSummary,
)
from app.services.quiz_scoring import is_within_time, score_answer
from app.services.sessions import get_session_row

# Question columns that are safe to show members (no correct answer).
PUBLIC_QUESTION_COLUMNS = "id, quiz_id, position, prompt, options, time_limit_seconds, opened_at"


async def create_quiz(
    db: AsyncClient, org_id: UUID, data: QuizCreate, created_by: UUID
) -> QuizSummary:
    """Saves a quiz and its questions as a draft, for a session of this church."""
    await get_session_row(db, org_id, data.session_id)
    quiz_row = {
        "org_id": str(org_id),
        "session_id": str(data.session_id),
        "title": data.title,
        "created_by": str(created_by),
    }
    quiz = (await db.table("quizzes").insert(quiz_row).execute()).data[0]

    questions = [
        {
            "quiz_id": quiz["id"],
            "position": position,
            "prompt": q.prompt,
            "options": q.options,
            "correct_index": q.correct_index,
            "time_limit_seconds": q.time_limit_seconds,
        }
        for position, q in enumerate(data.questions)
    ]
    try:
        await db.table("quiz_questions").insert(questions).execute()
    except APIError:
        # The client has no transactions, so undo the quiz row by hand.
        await db.table("quizzes").delete().eq("id", quiz["id"]).execute()
        raise
    return QuizSummary.model_validate(quiz)


async def list_session_quizzes(
    db: AsyncClient, org_id: UUID, session_id: UUID
) -> list[QuizDetail]:
    """Every quiz for a session with its questions in order (leaders only)."""
    columns = f"id, title, status, quiz_questions({PUBLIC_QUESTION_COLUMNS}, correct_index)"
    result = await (
        db.table("quizzes")
        .select(columns)
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .order("created_at")
        .execute()
    )
    quizzes = []
    for row in result.data:
        questions = sorted(row.pop("quiz_questions") or [], key=lambda q: q["position"])
        quizzes.append(QuizDetail.model_validate({**row, "questions": questions}))
    return quizzes


async def _question_in_church(
    db: AsyncClient, org_id: UUID, question_id: UUID, columns: str
) -> dict[str, Any]:
    """A question, only if its quiz belongs to this church."""
    result = await (
        db.table("quiz_questions")
        .select(f"{columns}, quizzes!inner(org_id, status)")
        .eq("id", str(question_id))
        .eq("quizzes.org_id", str(org_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Question")
    return result.data[0]


async def open_question(db: AsyncClient, org_id: UUID, question_id: UUID) -> PublicQuestion:
    """Starts the clock on a question and opens its quiz.

    The leader's browser then sends it to the room as a `quiz.question` message.
    """
    question = await _question_in_church(db, org_id, question_id, PUBLIC_QUESTION_COLUMNS)
    now = datetime.now(UTC).isoformat()
    await (
        db.table("quiz_questions").update({"opened_at": now}).eq("id", str(question_id)).execute()
    )
    await (
        db.table("quizzes")
        .update({"status": "open"})
        .eq("org_id", str(org_id))
        .eq("id", question["quiz_id"])
        .execute()
    )
    return PublicQuestion.model_validate({**question, "opened_at": now})


async def submit_answer(
    db: AsyncClient, org_id: UUID, question_id: UUID, profile_id: UUID, choice_index: int
) -> AnswerReceipt:
    """Records one member's answer, scored on the server."""
    question = await _question_in_church(
        db, org_id, question_id, "correct_index, time_limit_seconds, opened_at, options"
    )
    quiz_status = (question.get("quizzes") or {}).get("status")
    if not question["opened_at"] or quiz_status != "open":
        raise AppError(409, "This question is not open")
    if choice_index >= len(question["options"]):
        raise AppError(422, "That option does not exist")

    opened_at = datetime.fromisoformat(question["opened_at"])
    elapsed_ms = (datetime.now(UTC) - opened_at).total_seconds() * 1000
    time_limit_ms = question["time_limit_seconds"] * 1000
    if not is_within_time(elapsed_ms, time_limit_ms):
        raise AppError(409, "Time is up")

    is_correct = choice_index == question["correct_index"]
    answer = {
        "question_id": str(question_id),
        "profile_id": str(profile_id),
        "choice_index": choice_index,
        "is_correct": is_correct,
        "points": score_answer(
            is_correct=is_correct, elapsed_ms=elapsed_ms, time_limit_ms=time_limit_ms
        ),
    }
    try:
        await db.table("quiz_answers").insert(answer).execute()
    except APIError as exc:
        if exc.code == UNIQUE_VIOLATION:
            raise AppError(409, "You have already answered this question") from exc
        raise

    # Whether it was right is revealed with the results, not straight away.
    return AnswerReceipt(accepted=True)


async def close_quiz(db: AsyncClient, org_id: UUID, quiz_id: UUID) -> None:
    result = await (
        db.table("quizzes")
        .update({"status": "closed"})
        .eq("org_id", str(org_id))
        .eq("id", str(quiz_id))
        .execute()
    )
    if not result.data:
        raise not_found("Quiz")


async def get_leaderboard(
    db: AsyncClient, org_id: UUID, quiz_id: UUID, viewer_is_leader: bool
) -> list[LeaderboardEntry]:
    """Top 10 members by points. Members can see it once the quiz is closed."""
    quiz = await (
        db.table("quizzes")
        .select("status")
        .eq("org_id", str(org_id))
        .eq("id", str(quiz_id))
        .limit(1)
        .execute()
    )
    if not quiz.data:
        raise not_found("Quiz")
    if quiz.data[0]["status"] != "closed" and not viewer_is_leader:
        raise AppError(409, "Results appear when the quiz ends")

    answers = await (
        db.table("quiz_answers")
        .select(
            "profile_id, points, is_correct, profiles!profile_id(display_name), "
            "quiz_questions!inner(quiz_id)"
        )
        .eq("quiz_questions.quiz_id", str(quiz_id))
        .execute()
    )

    totals: dict[str, LeaderboardEntry] = {}
    for row in answers.data:
        entry = totals.setdefault(
            row["profile_id"],
            LeaderboardEntry(
                profile_id=row["profile_id"],
                display_name=(row.get("profiles") or {}).get("display_name", "Member"),
                points=0,
                correct=0,
            ),
        )
        entry.points += row["points"]
        entry.correct += 1 if row["is_correct"] else 0

    return sorted(totals.values(), key=lambda e: e.points, reverse=True)[:10]
