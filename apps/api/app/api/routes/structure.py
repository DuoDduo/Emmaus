"""Campuses, groups and attendance for one church.

Members can see the structure; pastors shape it; leaders take attendance.
Every change is written to the audit log.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime

from app.api.deps import Db, OrgAdmin, OrgLeader, OrgMember, OrgPastor, get_current_user
from app.schemas.church_structure import (
    AttendanceMark,
    AttendanceReport,
    Campus,
    CampusCreate,
    CampusUpdate,
    Group,
    GroupCreate,
    GroupMember,
    GroupMemberAdd,
    GroupUpdate,
    PeopleAttendanceReport,
    PersonAttendanceHistory,
    SessionAttendanceDetail,
)
from app.services import attendance, audit
from app.services import structure as service
from app.services.sessions import get_session_row

router = APIRouter(
    prefix="/orgs/{org_slug}",
    tags=["Campuses, groups and attendance"],
    dependencies=[Depends(get_current_user)],
)


async def _audit(db, ctx, action: str, kind: str, target: UUID, **extra: str) -> None:
    await audit.record(
        db,
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        action=action,
        target_type=kind,
        target_id=target,
        metadata=extra,
    )


# --- Campuses ----------------------------------------------------------------------------


@router.get("/campuses", response_model=list[Campus])
async def list_campuses(ctx: OrgMember, db: Db):
    return await service.list_campuses(db, ctx.org_id)


@router.post("/campuses", response_model=Campus, status_code=201)
async def create_campus(body: CampusCreate, ctx: OrgAdmin, db: Db):
    campus = await service.create_campus(db, ctx.org_id, body)
    await _audit(db, ctx, "campus.created", "campus", campus.id, name=campus.name)
    return campus


@router.patch("/campuses/{campus_id}", response_model=Campus)
async def update_campus(campus_id: UUID, body: CampusUpdate, ctx: OrgAdmin, db: Db):
    campus = await service.update_campus(db, ctx.org_id, campus_id, body)
    await _audit(db, ctx, "campus.updated", "campus", campus_id)
    return campus


@router.delete("/campuses/{campus_id}", status_code=204)
async def delete_campus(campus_id: UUID, ctx: OrgAdmin, db: Db) -> None:
    await service.delete_campus(db, ctx.org_id, campus_id)
    await _audit(db, ctx, "campus.deleted", "campus", campus_id)


# --- Groups --------------------------------------------------------------------------------


@router.get("/groups", response_model=list[Group])
async def list_groups(ctx: OrgMember, db: Db):
    return await service.list_groups(db, ctx.org_id)


@router.post("/groups", response_model=Group, status_code=201)
async def create_group(body: GroupCreate, ctx: OrgPastor, db: Db):
    group = await service.create_group(db, ctx.org_id, body)
    await _audit(db, ctx, "group.created", "group", group.id, name=group.name)
    return group


@router.patch("/groups/{group_id}", response_model=Group)
async def update_group(group_id: UUID, body: GroupUpdate, ctx: OrgPastor, db: Db):
    group = await service.update_group(db, ctx.org_id, group_id, body)
    await _audit(db, ctx, "group.updated", "group", group_id)
    return group


@router.delete("/groups/{group_id}", status_code=204)
async def delete_group(group_id: UUID, ctx: OrgPastor, db: Db) -> None:
    await service.delete_group(db, ctx.org_id, group_id)
    await _audit(db, ctx, "group.deleted", "group", group_id)


@router.get("/groups/{group_id}/members", response_model=list[GroupMember])
async def list_group_members(group_id: UUID, ctx: OrgMember, db: Db):
    return await service.list_group_members(db, ctx.org_id, group_id)


@router.post("/groups/{group_id}/members", status_code=204)
async def add_group_member(group_id: UUID, body: GroupMemberAdd, ctx: OrgPastor, db: Db) -> None:
    await service.add_group_member(db, ctx.org_id, group_id, body)
    await _audit(db, ctx, "group.member_added", "group", group_id, profile_id=str(body.profile_id))


@router.delete("/groups/{group_id}/members/{profile_id}", status_code=204)
async def remove_group_member(group_id: UUID, profile_id: UUID, ctx: OrgPastor, db: Db) -> None:
    await service.remove_group_member(db, ctx.org_id, group_id, profile_id)
    await _audit(db, ctx, "group.member_removed", "group", group_id, profile_id=str(profile_id))


# --- Attendance ----------------------------------------------------------------------------


@router.get("/sessions/{session_id}/attendance", response_model=SessionAttendanceDetail)
async def session_attendance(session_id: UUID, ctx: OrgLeader, db: Db):
    """Who came (members and guests, with time in the room) and who was expected but
    did not come."""
    session = await get_session_row(db, ctx.org_id, session_id)
    return await attendance.session_detail(db, ctx.org_id, session)


@router.post("/sessions/{session_id}/attendance", status_code=204)
async def mark_present(session_id: UUID, body: AttendanceMark, ctx: OrgLeader, db: Db) -> None:
    session = await get_session_row(db, ctx.org_id, session_id)
    await attendance.mark_present(db, ctx.org_id, session, body.profile_id, ctx.user.id, body.note)
    await _audit(
        db, ctx, "attendance.marked", "session", session_id, profile_id=str(body.profile_id)
    )


@router.delete("/sessions/{session_id}/attendance/{profile_id}", status_code=204)
async def unmark(session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await get_session_row(db, ctx.org_id, session_id)
    await attendance.unmark(db, ctx.org_id, session_id, profile_id)
    await _audit(db, ctx, "attendance.removed", "session", session_id, profile_id=str(profile_id))


def _range(since: datetime | None, until: datetime | None) -> tuple[datetime, datetime]:
    """Defaults to the last 30 days."""
    end = until or datetime.now(UTC)
    return since or end - timedelta(days=30), end


@router.get("/reports/attendance", response_model=AttendanceReport)
async def attendance_report(
    ctx: OrgPastor,
    db: Db,
    since: Annotated[AwareDatetime | None, Query()] = None,
    until: Annotated[AwareDatetime | None, Query()] = None,
):
    """Defaults to the last 30 days."""
    return await attendance.report(db, ctx.org_id, *_range(since, until))


@router.get("/reports/attendance/people", response_model=PeopleAttendanceReport)
async def people_report(
    ctx: OrgPastor,
    db: Db,
    since: Annotated[AwareDatetime | None, Query()] = None,
    until: Annotated[AwareDatetime | None, Query()] = None,
):
    """Every active member's attendance over the period (came, of how many, missed in a
    row, last came), and every guest who came. Defaults to the last 30 days."""
    return await attendance.people(db, ctx.org_id, *_range(since, until))


@router.get("/reports/attendance/people/{profile_id}", response_model=PersonAttendanceHistory)
async def person_history(
    profile_id: UUID,
    ctx: OrgPastor,
    db: Db,
    since: Annotated[AwareDatetime | None, Query()] = None,
    until: Annotated[AwareDatetime | None, Query()] = None,
):
    """One member's sessions over the period, and whether they came to each."""
    return await attendance.history(db, ctx.org_id, profile_id, *_range(since, until))
