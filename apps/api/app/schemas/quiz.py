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
