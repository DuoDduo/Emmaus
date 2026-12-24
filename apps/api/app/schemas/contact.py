"""The public contact form."""

from typing import Annotated, Literal

from pydantic import StringConstraints

from app.schemas.common import ApiModel
from app.schemas.organization import Email

Topic = Literal[
    "Registering my church",
    "Plans and pricing",
    "Help with my account",
    "A question",
    "Privacy request",
]
# One line only: these end up in an email's subject.
OneLine = StringConstraints(
    strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\r\n]+$"
)


class ContactMessage(ApiModel):
    name: Annotated[str, OneLine]
    email: Email
    church: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    topic: Topic
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=5, max_length=3000)
    ]
    # Hidden on the page, so only a robot fills it in.
    website: Annotated[str, StringConstraints(max_length=300)] = ""
