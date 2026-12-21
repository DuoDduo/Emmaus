"""Who someone is inside a live room.

Members join LiveKit as their profile id. Guests (people who joined one session from
its share link with only a name and email) join as "guest_<guest id>". Leader actions
take either form.
"""

from typing import Literal
from uuid import UUID

from app.core.errors import not_found

GUEST_PREFIX = "guest_"


def guest_identity(guest_id: UUID | str) -> str:
    return f"{GUEST_PREFIX}{guest_id}"


def parse_identity(identity: str) -> tuple[Literal["member", "guest"], UUID]:
    """("member", profile id) or ("guest", guest id). Anything else is 'not found'."""
    kind: Literal["member", "guest"] = "member"
    raw = identity
    if identity.startswith(GUEST_PREFIX):
        kind, raw = "guest", identity[len(GUEST_PREFIX) :]
    try:
        return kind, UUID(raw)
    except ValueError as exc:
        raise not_found("Person") from exc
