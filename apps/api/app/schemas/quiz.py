from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import Field, StringConstraints, model_validator

from app.core.constants import QuizStatus
from app.schemas.common import ApiModel

Prompt = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=280)]
Option = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]


class QuestionCreate(ApiModel):
    """One question as a leader writes it."""

    prompt: Prompt
    options: list[Option] = Field(min_length=2, max_length=6)
    correct_index: int = Field(ge=0)
    time_limit_seconds: int = Field(default=20, ge=5, le=120)

    @model_validator(mode="after")
    def correct_answer_exists(self) -> Self:
        if self.correct_index >= len(self.options):
            raise ValueError("The correct answer must be one of the options")
        return self


class QuizCreate(ApiModel):
    """Body of POST /quizzes (leaders only)."""

    session_id: UUID
    title: Title
    questions: list[QuestionCreate] = Field(min_length=1, max_length=30)


class QuizSummary(ApiModel):
    id: UUID
    title: str
    status: QuizStatus


class PublicQuestion(ApiModel):
    """A question as members see it: the correct answer is never included."""

    id: UUID
    position: int
    prompt: str
    options: list[str]
    time_limit_seconds: int
    opened_at: datetime | None


class LeaderQuestion(PublicQuestion):
    """A question as the leader running the quiz sees it, with the answer."""

    correct_index: int


class QuizDetail(ApiModel):
    """A quiz with all its questions, for the leader's controls."""

    id: UUID
    title: str
    status: QuizStatus
    questions: list[LeaderQuestion]


class AnswerSubmit(ApiModel):
    """Body of POST /quizzes/questions/{id}/answers."""

    choice_index: int = Field(ge=0, le=5)


class AnswerReceipt(ApiModel):
    accepted: bool


class LeaderboardEntry(ApiModel):
    profile_id: UUID
    display_name: str
    points: int
    correct: int


class RankedEntry(LeaderboardEntry):
    """A place on the board. `previous_rank` is where they were before this question
    (None if they had not scored yet), so the board can show who moved up."""

    rank: int
    previous_rank: int | None = None


class MyQuestionResult(ApiModel):
    answered: bool
    correct: bool
    points: int  # for this question
    total_points: int
    rank: int | None
    streak: int  # correct answers in a row, ending with this one


class QuestionResults(ApiModel):
    """What everyone sees after a question's time is up: the right answer, how many
    picked each option, the top five so far, and the viewer's own result."""

    question_id: UUID
    quiz_id: UUID
    position: int
    total_questions: int
    is_last: bool
    prompt: str
    options: list[str]
    correct_index: int
    counts: list[int]
    answered: int
    leaderboard: list[RankedEntry]
    me: MyQuestionResult | None = None


class QuestionProgress(ApiModel):
    """How many have answered the open question so far (leaders)."""

    answered: int


class MyStanding(ApiModel):
    rank: int
    points: int
    correct: int


class Standings(ApiModel):
    """The final board, for the celebration: the top ten, how many played and the
    viewer's own place."""

    leaderboard: list[RankedEntry]
    players: int
    questions: int
    me: MyStanding | None = None


class ReportPerson(ApiModel):
    """One player's line in a quiz report."""

    profile_id: UUID
    display_name: str
    rank: int
    points: int
    correct: int
    answered: int
    passed: bool


class NonPlayer(ApiModel):
    """Someone who was at the session but answered no questions."""

    profile_id: UUID
    display_name: str


class ReviewQuestion(ApiModel):
    """One question looked back on: the right answer, how people answered and, for the
    viewer, what they picked."""

    question_id: UUID
    position: int
    prompt: str
    options: list[str]
    correct_index: int
    counts: list[int]
    answered: int
    correct_count: int
    my_choice: int | None = None


class QuizReport(ApiModel):
    """Looking back on a quiz. Leaders see everyone by name; members see the review and
    their own line. Passing means at least half the questions right."""

    quiz_id: UUID
    title: str
    status: QuizStatus
    questions: int
    pass_mark: int
    attempted: int
    passed: int
    people: list[ReportPerson]
    did_not_play: list[NonPlayer]
    review: list[ReviewQuestion]
    me: ReportPerson | None = None


class QuizTemplate(ApiModel):
    """A ready-made quiz a leader can add to a session in one tap."""

    id: str
    title: str
    description: str
    questions: int


class QuizFromTemplate(ApiModel):
    session_id: UUID
    template_id: str
