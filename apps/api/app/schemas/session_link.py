"""Share links for sessions: the leader's link, what the link shows, and accepting it."""

from datetime import datetime
from uuid import UUID

from app.core.constants import SessionKind, SessionStatus
from app.schemas.common import ApiModel
from app.schemas.organization import PublicOrganization


class SessionShareLink(ApiModel):
    """GET /orgs/{slug}/sessions/{id}/share-link (leaders): the link to send around."""

    url: str
    token: str


class SharedSession(ApiModel):
    """The parts of a session that a share link shows before anyone signs in."""

    id: UUID
    title: str
    kind: SessionKind
    status: SessionStatus
    starts_at: datetime
    ends_at: datetime | None
    passage: str | None
    # Whether people may join without an account, with a name and email.
    allow_guests: bool = False


class SessionLinkPreview(ApiModel):
    """GET /public/session-links/{token}: the church and the session, no sign-in needed."""

    church: PublicOrganization
    session: SharedSession


class SessionLinkAccepted(ApiModel):
    """POST /session-links/{token}/accept: where the person is now.

    `joined_church` is true when accepting made them a member. `registered` is false
    only when the session was already full; they are still in the church then.
    """

    slug: str
    session_id: UUID
    session_status: SessionStatus
    starts_at: datetime
    joined_church: bool
    registered: bool
    full: bool
