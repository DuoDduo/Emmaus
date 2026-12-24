"""People in a church: directory, roles, removal, and join requests."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    CurrentUser,
    Db,
    LiveKit,
    OrgLeader,
    OrgMember,
    OrgPastor,
    get_current_user,
)
from app.core.errors import AppError, not_found
from app.schemas.common import ApiModel
from app.schemas.profile import Member, RoleUpdate
from app.services import live_room, members, organizations

router = APIRouter(
    prefix="/orgs/{org_slug}", tags=["Members"], dependencies=[Depends(get_current_user)]
)


class JoinResult(ApiModel):
    status: Literal["active", "pending", "suspended"]


@router.get("/members", response_model=list[Member])
async def list_members(
    ctx: OrgMember,
    db: Db,
    status: Annotated[Literal["active", "pending"], Query()] = "active",
):
    """The directory. Pending join requests are listed for leaders and above."""
    if status == "pending" and not ctx.at_least("leader"):
        raise AppError(403, "Only church leaders can see join requests")
    return await members.list_members(db, ctx.org_id, ctx.role, status)


@router.patch("/members/{profile_id}", response_model=Member)
async def set_role(profile_id: UUID, body: RoleUpdate, ctx: OrgPastor, db: Db):
    return await members.set_role(db, ctx.org_id, ctx.user, ctx.role, profile_id, body.role)


@router.delete("/members/{profile_id}", status_code=204)
async def remove_member(profile_id: UUID, ctx: OrgMember, db: Db, livekit: LiveKit) -> None:
    """Remove someone (pastors and above), or leave the church (anyone, for themselves).
    They also leave any live room of the church they are in."""
    await members.remove(db, ctx.org_id, ctx.user, ctx.role, profile_id)
    await live_room.leave_live_rooms(db, livekit, ctx.org_id, profile_id)


@router.post("/members/{profile_id}/approve", status_code=204)
async def approve_request(profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await members.decide_request(db, ctx.org_id, ctx.user, profile_id, approve=True)


@router.post("/members/{profile_id}/decline", status_code=204)
async def decline_request(profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await members.decide_request(db, ctx.org_id, ctx.user, profile_id, approve=False)


@router.post("/join", response_model=JoinResult)
async def request_to_join(org_slug: str, user: CurrentUser, db: Db):
    """Ask to join a church. Not a member yet, so this does not use OrgMember."""
    org = await organizations.find_by_slug(db, org_slug)
    if not org or org["status"] != "active":
        raise not_found("Church")
    return JoinResult(status=await members.request_to_join(db, org, user))
