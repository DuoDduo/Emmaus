"""The staff console: overview, staff and teams, the support inbox and the error log.

Viewers read everything here. Agents also answer and update support requests and work
errors. Admins also give work to others and run teams. Owners also manage staff.
"""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query

from app.api.deps import (
    AppSettings,
    Db,
    StaffAdmin,
    StaffAgent,
    StaffOwner,
    StaffSignedIn,
    StaffViewer,
)
from app.schemas.console import (
    AppErrorEntry,
    ChurchDetail,
    ErrorUpdate,
    Overview,
    PersonDetail,
    StaffAdd,
    StaffInvite,
    StaffInviteCreate,
    StaffInviteCreated,
    StaffMe,
    StaffMember,
    StaffReply,
    StaffTicket,
    StaffUpdate,
    Team,
    TeamCreate,
    TeamUpdate,
    TicketUpdate,
)
from app.services import app_errors, console, staff, staff_invites, support

router = APIRouter(prefix="/platform", tags=["Staff console"])

Search = Annotated[str, Query(max_length=80)]


@router.get("/me", response_model=StaffMe)
async def me(who: StaffSignedIn, db: Db):
    """Your role, title and teams, so the console shows what you may do, and whether you
    have entered your two-step code in this sign-in (everything else needs it)."""
    return await staff.me(db, who.id, who.user.aal)


@router.get("/overview", response_model=Overview)
async def overview(who: StaffViewer, db: Db):
    return await console.overview(db, who.id)


# --- Staff and teams ---------------------------------------------------------------------


@router.get("/staff", response_model=list[StaffMember])
async def list_staff(who: StaffViewer, db: Db):
    return await staff.list_staff(db)


@router.post("/staff", response_model=StaffMember, status_code=201)
async def add_staff(body: StaffAdd, who: StaffOwner, db: Db):
    """Add someone with an Emmaus account to the staff, by their sign-in email (owners)."""
    return await staff.add_staff(db, who.id, body)


@router.get("/staff/invites", response_model=list[StaffInvite])
async def list_invites(who: StaffViewer, db: Db):
    """Invitations that are still waiting to be accepted."""
    return await staff_invites.list_open(db)


@router.post("/staff/invites", response_model=StaffInviteCreated, status_code=201)
async def invite_staff(body: StaffInviteCreate, who: StaffOwner, db: Db, settings: AppSettings):
    """Email a new hire a link to join the staff. Inviting again replaces the old link
    (owners)."""
    return await staff_invites.create(db, settings, who.user, body)


@router.delete("/staff/invites/{invite_id}", status_code=204)
async def withdraw_invite(invite_id: UUID, who: StaffOwner, db: Db) -> None:
    await staff_invites.revoke(db, who.user, invite_id)


@router.post("/staff/{profile_id}/reset-two-step", status_code=204)
async def reset_two_step(profile_id: UUID, who: StaffOwner, db: Db) -> None:
    """Remove someone's authenticator app after a lost or new phone (owners)."""
    await staff.reset_two_step(db, who.id, profile_id)


@router.patch("/staff/{profile_id}", response_model=StaffMember)
async def update_staff(profile_id: UUID, body: StaffUpdate, who: StaffOwner, db: Db):
    """Change a staff member's role, title or teams (owners)."""
    return await staff.update_staff(db, who.id, profile_id, body)


@router.delete("/staff/{profile_id}", status_code=204)
async def remove_staff(profile_id: UUID, who: StaffOwner, db: Db) -> None:
    """Take someone off the staff. Their open requests go back to the queue (owners)."""
    await staff.remove_staff(db, who.id, profile_id)


@router.get("/teams", response_model=list[Team])
async def list_teams(who: StaffViewer, db: Db):
    return await staff.list_teams(db)


@router.post("/teams", response_model=Team, status_code=201)
async def create_team(body: TeamCreate, who: StaffAdmin, db: Db):
    return await staff.create_team(db, who.id, body)


@router.patch("/teams/{team_id}", response_model=Team)
async def update_team(team_id: UUID, body: TeamUpdate, who: StaffAdmin, db: Db):
    return await staff.update_team(db, who.id, team_id, body)


@router.delete("/teams/{team_id}", status_code=204)
async def delete_team(team_id: UUID, who: StaffAdmin, db: Db) -> None:
    """Delete a team. Its requests and errors stay, without a team."""
    await staff.delete_team(db, who.id, team_id)


# --- Support inbox -----------------------------------------------------------------------


@router.get("/support", response_model=list[StaffTicket])
async def inbox(
    who: StaffViewer,
    db: Db,
    view: Literal["mine", "unassigned", "teams", "all"] = "all",
    status: Literal["active", "open", "pending", "resolved", "closed", "everything"] = "active",
    priority: Literal["low", "normal", "high", "urgent"] | None = None,
    q: Search = "",
):
    """Support requests, urgent first. `view` narrows to yours, unassigned or your teams'."""
    return await support.inbox(db, who.id, view=view, status=status, priority=priority, search=q)


@router.get("/support/{ticket_id}", response_model=StaffTicket)
async def ticket(ticket_id: UUID, who: StaffViewer, db: Db):
    """One request with the whole conversation, internal notes included."""
    return await support.staff_ticket(db, ticket_id)


@router.post("/support/{ticket_id}/messages", response_model=StaffTicket, status_code=201)
async def reply(ticket_id: UUID, body: StaffReply, who: StaffAgent, db: Db, settings: AppSettings):
    """Answer the requester (they get an email) or add an internal note (staff only)."""
    return await support.staff_reply(db, settings, who.user, ticket_id, body)


@router.patch("/support/{ticket_id}", response_model=StaffTicket)
async def update_ticket(ticket_id: UUID, body: TicketUpdate, who: StaffAgent, db: Db):
    """Status, priority, category, assignee and team. Agents can take a request for
    themselves; giving it to someone else needs an admin."""
    return await support.update_ticket(
        db, who.user, ticket_id, body, can_assign_others=who.at_least("admin")
    )


# --- Error log -----------------------------------------------------------------------------


@router.get("/errors", response_model=list[AppErrorEntry])
async def list_errors(
    who: StaffViewer,
    db: Db,
    status: Literal["active", "new", "investigating", "resolved", "ignored", "all"] = "active",
):
    return await app_errors.list_errors(db, status)


@router.get("/errors/{error_id}", response_model=AppErrorEntry)
async def get_error(error_id: UUID, who: StaffViewer, db: Db):
    return await app_errors.get_error(db, error_id)


@router.patch("/errors/{error_id}", response_model=AppErrorEntry)
async def update_error(error_id: UUID, body: ErrorUpdate, who: StaffAgent, db: Db):
    return await app_errors.update_error(db, who.id, error_id, body)


# --- One church, one person ------------------------------------------------------------------


@router.get("/churches/{org_id}/detail", response_model=ChurchDetail)
async def church_detail(org_id: UUID, who: StaffViewer, db: Db):
    return await console.church_detail(db, org_id)


@router.get("/users/{profile_id}/detail", response_model=PersonDetail)
async def person_detail(profile_id: UUID, who: StaffViewer, db: Db):
    return await console.person_detail(db, profile_id)
