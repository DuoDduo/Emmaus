from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import StringConstraints

from app.schemas.common import ApiModel

Body = Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)]
Reference = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]


class BibleNote(ApiModel):
    """A personal note on a passage. No body means it is a bookmark."""

    id: UUID
    reference: str
    passage_id: str
    body: str | None = None
    created_at: datetime
    updated_at: datetime


class BibleNoteCreate(ApiModel):
    reference: Reference
    body: Body | None = None


class BibleNoteUpdate(ApiModel):
    body: Body | None = None
