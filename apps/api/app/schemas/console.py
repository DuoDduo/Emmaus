"""The staff console: staff and teams, the support inbox, the error log and overview.

Members and leaders reach support through `SupportTicketCreate` and friends; staff see
the same tickets, with internal notes, through the `Staff*` shapes.
"""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.schemas.common import ApiModel
from app.schemas.organization import Email

StaffRole = Literal["owner", "admin", "agent", "viewer"]
TicketStatus = Literal["open", "pending", "resolved", "closed"]
TicketPriority = Literal["low", "normal", "high", "urgent"]
TicketCategory = Literal["question", "problem", "account", "church", "billing", "feedback"]
ErrorStatus = Literal["new", "investigating", "resolved", "ignored"]

Subject = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=140)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
TeamName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)]


# --- Staff and teams ---------------------------------------------------------------------


class TeamRef(ApiModel):
    id: UUID
    name: str


class StaffMember(ApiModel):
    profile_id: UUID
    display_name: str
    email: str | None = None
    role: StaffRole
    title: str | None = None
    teams: list[TeamRef] = []
    granted_at: datetime | None = None
    open_tickets: int = 0
    # Whether they have set up an authenticator app (None if Supabase could not be asked).
    two_step_on: bool | None = None


class StaffMe(StaffMember):
    """The signed-in member of staff, so the console can show what they may do."""

    # False until they enter their two-step code in this sign-in; the console asks for it.
    two_step_done: bool = False


class StaffAdd(ApiModel):
    """Someone who already has an Emmaus account, by the email they sign in with."""

    email: Email
    role: StaffRole = "agent"
    title: Title | None = None
    team_ids: list[UUID] = Field(default_factory=list, max_length=20)


InviteState = Literal["open", "accepted", "revoked", "expired"]


class StaffInviteCreate(ApiModel):
    """Invite a new hire by email. They make their account (or sign in) from the link."""

    email: Email
    role: StaffRole = "agent"
    title: Title | None = None
    team_ids: list[UUID] = Field(default_factory=list, max_length=20)


class StaffInvite(ApiModel):
    id: UUID
    email: str
    role: StaffRole
    title: str | None = None
    teams: list[TeamRef] = []
    invited_by_name: str | None = None
    created_at: datetime
    expires_at: datetime
    state: InviteState


class StaffInviteCreated(StaffInvite):
    """Shown once to the owner: the link, to send another way if the email is slow."""

    link: str


class StaffInvitePreview(ApiModel):
    """What the invited person sees before they accept. The email is partly hidden."""

    email: str
    role: StaffRole
    title: str | None = None
    invited_by_name: str | None = None
    state: InviteState


class StaffUpdate(ApiModel):
    role: StaffRole | None = None
    title: Title | None = None
    team_ids: list[UUID] | None = Field(default=None, max_length=20)


class Team(ApiModel):
    id: UUID
    name: str
    description: str | None = None
    members: list[TeamRef] = []  # here `id` is the member's profile id and `name` their name
    open_tickets: int = 0


class TeamCreate(ApiModel):
    name: TeamName
    description: ShortText | None = None


class TeamUpdate(ApiModel):
    name: TeamName | None = None
    description: ShortText | None = None


# --- Support -----------------------------------------------------------------------------


class SupportTicketCreate(ApiModel):
    subject: Subject
    category: TicketCategory = "question"
    body: Body
    org_slug: Annotated[str, StringConstraints(max_length=60)] | None = None
    page: Annotated[str, StringConstraints(max_length=300)] | None = None


class SupportReply(ApiModel):
    body: Body


class SupportMessage(ApiModel):
    id: UUID
    author_name: str
    from_staff: bool
    internal: bool = False
    body: str
    created_at: datetime


class SupportTicket(ApiModel):
    """A request as its requester sees it (no internal notes, no assignee)."""

    id: UUID
    number: int
    subject: str
    category: TicketCategory
    status: TicketStatus
    created_at: datetime
    updated_at: datetime
    church_name: str | None = None
    unread: bool = False
    messages: list[SupportMessage] = []


class StaffTicket(ApiModel):
    """A request as staff see it."""

    id: UUID
    number: int
    subject: str
    category: TicketCategory
    status: TicketStatus
    priority: TicketPriority
    requester_id: UUID | None = None
    requester_name: str
    requester_email: str | None = None
    org_id: UUID | None = None
    church_name: str | None = None
    assignee_id: UUID | None = None
    assignee_name: str | None = None
    team_id: UUID | None = None
    team_name: str | None = None
    page: str | None = None
    created_at: datetime
    updated_at: datetime
    last_requester_reply_at: datetime | None = None
    last_staff_reply_at: datetime | None = None
    waiting_on_staff: bool = False
    messages: list[SupportMessage] = []


class StaffReply(ApiModel):
    body: Body
    internal: bool = False


class TicketUpdate(ApiModel):
    status: TicketStatus | None = None
    priority: TicketPriority | None = None
    category: TicketCategory | None = None
    assignee_id: UUID | None = None
    team_id: UUID | None = None
    unassign: bool = False  # true clears the assignee (None alone means "leave as is")
    clear_team: bool = False


# --- Errors ------------------------------------------------------------------------------


class ClientError(ApiModel):
    """An error the website caught in someone's browser."""

    kind: Annotated[str, StringConstraints(max_length=120)] = "Error"
    message: Annotated[str, StringConstraints(max_length=500)]
    location: Annotated[str, StringConstraints(max_length=300)] | None = None
    detail: Annotated[str, StringConstraints(max_length=4000)] | None = None


class AppErrorEntry(ApiModel):
    id: UUID
    source: Literal["api", "web"]
    kind: str
    message: str
    location: str | None = None
    detail: str | None = None
    occurrences: int
    status: ErrorStatus
    assignee_id: UUID | None = None
    assignee_name: str | None = None
    team_id: UUID | None = None
    team_name: str | None = None
    last_church_name: str | None = None
    first_seen_at: datetime
    last_seen_at: datetime


class ErrorUpdate(ApiModel):
    status: ErrorStatus | None = None
    assignee_id: UUID | None = None
    team_id: UUID | None = None
    unassign: bool = False
    clear_team: bool = False


# --- Overview and detail pages --------------------------------------------------------------


class Overview(ApiModel):
    churches_active: int
    churches_pending: int
    churches_suspended: int
    people: int
    people_new_this_week: int
    people_suspended: int
    tickets_open: int
    tickets_unassigned: int
    tickets_urgent: int
    tickets_mine: int
    errors_new: int
    errors_last_day: int
    jobs_stale: bool
    deletion_requests: int


class ChurchPerson(ApiModel):
    profile_id: UUID
    display_name: str
    email: str | None = None
    role: str


class ChurchDetail(ApiModel):
    id: UUID
    name: str
    slug: str
    status: str
    plan_id: str | None = None
    created_at: datetime
    members: int
    leaders: list[ChurchPerson]
    sessions_last_30_days: int
    tickets: list[StaffTicket]


class PersonChurch(ApiModel):
    org_id: UUID
    name: str
    slug: str
    role: str
    status: str


class PersonDetail(ApiModel):
    id: UUID
    display_name: str
    email: str | None = None
    created_at: datetime | None = None
    suspended_at: datetime | None = None
    suspended_reason: str | None = None
    deletion_requested_at: datetime | None = None
    staff_role: StaffRole | None = None
    churches: list[PersonChurch]
    tickets: list[StaffTicket]
