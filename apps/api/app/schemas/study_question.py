"""The question box: questions sent in for whoever leads the study."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel

QuestionStatus = Literal["open", "answered", "hidden"]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]


class StudyQuestionCreate(ApiModel):
    body: Body
    # Leaders still cannot see who asked a question sent without a name.
    anonymous: bool = False


class StudyQuestionVote(ApiModel):
    """True to want a question answered too, false to take the vote back."""

    voted: bool


class StudyQuestionUpdate(ApiModel):
    """Leaders: mark a question answered, hide it, or open it again."""

    status: QuestionStatus


class StudyQuestion(ApiModel):
    id: UUID
    body: str
    author_name: str | None  # None when asked without a name
    is_guest: bool
    is_mine: bool
    status: QuestionStatus
    votes: int
    voted: bool
    created_at: datetime
    answered_at: datetime | None = None
