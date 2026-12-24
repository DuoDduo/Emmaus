"""Live quizzes. Timing and scoring happen here, so nobody can change a score
from the browser. Every lookup is limited to one church."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.constants import QUIZ_ANSWER_GRACE_MS, UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.core.quiz_templates import BY_ID as TEMPLATES_BY_ID
from app.core.quiz_templates import TEMPLATES
from app.core.rows import all_rows
from app.schemas.quiz import (
    AnswerReceipt,
    LeaderboardEntry,
    MyQuestionResult,
    MyStanding,
    NonPlayer,
    PublicQuestion,
    QuestionCreate,
    QuestionProgress,
    QuestionResults,
    QuizCreate,
    QuizDetail,
    QuizReport,
    QuizSummary,
    QuizTemplate,
    RankedEntry,
    ReportPerson,
    ReviewQuestion,
    Standings,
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

    answers = await all_rows(
        lambda: (
            db.table("quiz_answers")
            .select(
                "profile_id, points, is_correct, profiles!profile_id(display_name), "
                "quiz_questions!inner(quiz_id)"
            )
            .eq("quiz_questions.quiz_id", str(quiz_id))
        ),
        "id",
    )

    totals: dict[str, LeaderboardEntry] = {}
    for row in answers:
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


# --- Ready-made quizzes ------------------------------------------------------------------


def list_templates() -> list[QuizTemplate]:
    return [
        QuizTemplate(
            id=t["id"],
            title=t["title"],
            description=t["description"],
            questions=len(t["questions"]),
        )
        for t in TEMPLATES
    ]


async def create_from_template(
    db: AsyncClient, org_id: UUID, session_id: UUID, template_id: str, created_by: UUID
) -> QuizSummary:
    """Copies a ready-made quiz into this session as a draft the church can run or edit."""
    template = TEMPLATES_BY_ID.get(template_id)
    if not template:
        raise not_found("Ready-made quiz")
    data = QuizCreate(
        session_id=session_id,
        title=template["title"],
        questions=[QuestionCreate.model_validate(q) for q in template["questions"]],
    )
    return await create_quiz(db, org_id, data, created_by)


# --- After each question: answer, counts and the board ---------------------------------------


def _parse(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _rank(totals: dict[str, dict[str, Any]]) -> list[tuple[str, dict[str, Any]]]:
    """Highest points first; equal points by name, so the order stays steady."""
    return sorted(totals.items(), key=lambda item: (-item[1]["points"], item[1]["name"].lower()))


def _totals(answers: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    totals: dict[str, dict[str, Any]] = {}
    for row in answers:
        entry = totals.setdefault(
            row["profile_id"],
            {
                "name": (row.get("profiles") or {}).get("display_name") or "Member",
                "points": 0,
                "correct": 0,
            },
        )
        entry["points"] += row["points"]
        entry["correct"] += 1 if row["is_correct"] else 0
    return totals


async def _quiz_questions(db: AsyncClient, quiz_id: str) -> list[dict[str, Any]]:
    result = await (
        db.table("quiz_questions")
        .select("id, position, opened_at")
        .eq("quiz_id", quiz_id)
        .order("position")
        .execute()
    )
    return sorted(result.data, key=lambda q: q["position"])


async def _answers(db: AsyncClient, question_ids: list[str]) -> list[dict[str, Any]]:
    if not question_ids:
        return []
    return await all_rows(
        lambda: (
            db.table("quiz_answers")
            .select(
                "question_id, profile_id, choice_index, is_correct, points, "
                "profiles!profile_id(display_name)"
            )
            .in_("question_id", question_ids)
        ),
        "question_id",
        "profile_id",
    )


async def question_results(
    db: AsyncClient,
    org_id: UUID,
    question_id: UUID,
    viewer_id: UUID,
    viewer_is_leader: bool,
    now: datetime | None = None,
) -> QuestionResults:
    """The right answer, how many picked each option, the top five so far (with where
    each stood before this question) and the viewer's own result. Members see it once
    the question's time is up; the leader running it can see it any time."""
    now = now or datetime.now(UTC)
    question = await _question_in_church(
        db,
        org_id,
        question_id,
        "id, quiz_id, position, prompt, options, correct_index, time_limit_seconds, opened_at",
    )
    if not question["opened_at"]:
        raise AppError(409, "This question has not been shown yet")
    quiz_status = (question.get("quizzes") or {}).get("status")
    ends = _parse(question["opened_at"]).timestamp() * 1000 + (
        question["time_limit_seconds"] * 1000 + QUIZ_ANSWER_GRACE_MS
    )
    if not viewer_is_leader and quiz_status != "closed" and now.timestamp() * 1000 < ends:
        raise AppError(409, "Results appear when time is up")

    questions = await _quiz_questions(db, question["quiz_id"])
    shown = [q for q in questions if q["opened_at"] and q["position"] <= question["position"]]
    answers = await _answers(db, [q["id"] for q in shown])
    this_id = str(question["id"])
    now_totals = _totals(answers)
    before_totals = _totals([a for a in answers if a["question_id"] != this_id])
    before_rank = {pid: i + 1 for i, (pid, _) in enumerate(_rank(before_totals))}
    ranked = _rank(now_totals)
    rank_of = {pid: i + 1 for i, (pid, _) in enumerate(ranked)}

    mine = [a for a in answers if a["question_id"] == this_id]
    counts = [0] * len(question["options"])
    for row in mine:
        if 0 <= row["choice_index"] < len(counts):
            counts[row["choice_index"]] += 1

    me = None
    viewer = str(viewer_id)
    if not viewer_is_leader or viewer in now_totals:
        own = next((a for a in mine if a["profile_id"] == viewer), None)
        by_question = {a["question_id"]: a for a in answers if a["profile_id"] == viewer}
        streak = 0
        for q in reversed(shown):
            answer = by_question.get(q["id"])
            if not answer or not answer["is_correct"]:
                break
            streak += 1
        me = MyQuestionResult(
            answered=own is not None,
            correct=bool(own and own["is_correct"]),
            points=own["points"] if own else 0,
            total_points=now_totals.get(viewer, {}).get("points", 0),
            rank=rank_of.get(viewer),
            streak=streak,
        )

    return QuestionResults(
        question_id=question["id"],
        quiz_id=question["quiz_id"],
        position=question["position"],
        total_questions=len(questions),
        is_last=question["position"] == questions[-1]["position"],
        prompt=question["prompt"],
        options=question["options"],
        correct_index=question["correct_index"],
        counts=counts,
        answered=len(mine),
        leaderboard=[
            RankedEntry(
                profile_id=pid,
                display_name=entry["name"],
                points=entry["points"],
                correct=entry["correct"],
                rank=i + 1,
                previous_rank=before_rank.get(pid),
            )
            for i, (pid, entry) in enumerate(ranked[:5])
        ],
        me=me,
    )


async def question_progress(db: AsyncClient, org_id: UUID, question_id: UUID) -> QuestionProgress:
    """How many have answered so far, for the leader's screen while the clock runs."""
    await _question_in_church(db, org_id, question_id, "id")
    result = await (
        db.table("quiz_answers")
        .select("profile_id", count="exact")
        .eq("question_id", str(question_id))
        .execute()
    )
    return QuestionProgress(answered=result.count or len(result.data))


async def standings(
    db: AsyncClient, org_id: UUID, quiz_id: UUID, viewer_id: UUID, viewer_is_leader: bool
) -> Standings:
    """The final board for the celebration. Members see it once the quiz has ended."""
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
    questions = await _quiz_questions(db, str(quiz_id))
    shown = [q for q in questions if q["opened_at"]]
    totals = _totals(await _answers(db, [q["id"] for q in shown]))
    ranked = _rank(totals)
    me = None
    for i, (pid, entry) in enumerate(ranked):
        if pid == str(viewer_id):
            me = MyStanding(rank=i + 1, points=entry["points"], correct=entry["correct"])
    return Standings(
        leaderboard=[
            RankedEntry(
                profile_id=pid,
                display_name=entry["name"],
                points=entry["points"],
                correct=entry["correct"],
                rank=i + 1,
            )
            for i, (pid, entry) in enumerate(ranked[:10])
        ],
        players=len(ranked),
        questions=len(shown),
        me=me,
    )


# --- Looking back: the quiz report ---------------------------------------------------------


def pass_mark(questions: int) -> int:
    """Right answers needed to pass: half the questions shown, rounded up."""
    return (questions + 1) // 2


async def report(
    db: AsyncClient, org_id: UUID, quiz_id: UUID, viewer_id: UUID, viewer_is_leader: bool
) -> QuizReport:
    """How many attempted the quiz, who passed and who missed it, who was at the session
    but didn't play, and a review of every question. Members see it once the quiz has
    ended, without other people's names."""
    quiz = await (
        db.table("quizzes")
        .select("id, title, status, session_id")
        .eq("org_id", str(org_id))
        .eq("id", str(quiz_id))
        .limit(1)
        .execute()
    )
    if not quiz.data:
        raise not_found("Quiz")
    row = quiz.data[0]
    if row["status"] != "closed" and not viewer_is_leader:
        raise AppError(409, "The review opens when the quiz ends")

    result = await (
        db.table("quiz_questions")
        .select("id, position, prompt, options, correct_index, opened_at")
        .eq("quiz_id", str(quiz_id))
        .order("position")
        .execute()
    )
    shown = sorted((q for q in result.data if q["opened_at"]), key=lambda q: q["position"])
    answers = await _answers(db, [q["id"] for q in shown])
    needed = pass_mark(len(shown))

    answered_by: dict[str, int] = {}
    for answer in answers:
        answered_by[answer["profile_id"]] = answered_by.get(answer["profile_id"], 0) + 1
    ranked = _rank(_totals(answers))
    everyone = [
        ReportPerson(
            profile_id=pid,
            display_name=entry["name"],
            rank=i + 1,
            points=entry["points"],
            correct=entry["correct"],
            answered=answered_by.get(pid, 0),
            passed=bool(shown) and entry["correct"] >= needed,
        )
        for i, (pid, entry) in enumerate(ranked)
    ]
    viewer = str(viewer_id)
    me = next((person for person in everyone if str(person.profile_id) == viewer), None)

    review = []
    for q in shown:
        mine = [a for a in answers if a["question_id"] == q["id"]]
        counts = [0] * len(q["options"])
        for answer in mine:
            if 0 <= answer["choice_index"] < len(counts):
                counts[answer["choice_index"]] += 1
        own = next((a for a in mine if a["profile_id"] == viewer), None)
        review.append(
            ReviewQuestion(
                question_id=q["id"],
                position=q["position"],
                prompt=q["prompt"],
                options=q["options"],
                correct_index=q["correct_index"],
                counts=counts,
                answered=len(mine),
                correct_count=sum(1 for a in mine if a["is_correct"]),
                my_choice=own["choice_index"] if own else None,
            )
        )

    did_not_play: list[NonPlayer] = []
    if viewer_is_leader and row.get("session_id"):
        present = await all_rows(
            lambda: (
                db.table("attendance")
                .select("profile_id, profiles!profile_id(display_name)")
                .eq("org_id", str(org_id))
                .eq("session_id", str(row["session_id"]))
            ),
            "profile_id",
        )
        played = set(answered_by)
        did_not_play = sorted(
            (
                NonPlayer(
                    profile_id=p["profile_id"],
                    display_name=(p.get("profiles") or {}).get("display_name") or "Member",
                )
                for p in present
                if p["profile_id"] not in played
            ),
            key=lambda person: person.display_name.lower(),
        )

    return QuizReport(
        quiz_id=row["id"],
        title=row["title"],
        status=row["status"],
        questions=len(shown),
        pass_mark=needed,
        attempted=len(everyone),
        passed=sum(1 for person in everyone if person.passed),
        people=everyone if viewer_is_leader else [],
        did_not_play=did_not_play,
        review=review,
        me=me,
    )
