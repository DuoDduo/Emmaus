"""Campuses, groups (ministries, departments, small groups) and attendance."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.core.constants import GroupKind
from app.schemas.common import ApiModel

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
Text300 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
Text500 = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class Campus(ApiModel):
    id: UUID
    name: str
    address: str | None = None
    timezone: str | None = None


class CampusCreate(ApiModel):
    name: Name
    address: Text300 | None = None
    timezone: Annotated[str, StringConstraints(max_length=64)] | None = None


class CampusUpdate(ApiModel):
    name: Name | None = None
    address: Text300 | None = None
    timezone: Annotated[str, StringConstraints(max_length=64)] | None = None


class Group(ApiModel):
    id: UUID
    name: str
    description: str | None = None
    kind: GroupKind
    campus_id: UUID | None = None
    leader_id: UUID | None = None
    member_count: int = 0


class GroupCreate(ApiModel):
    name: Name
    description: Text500 | None = None
    kind: GroupKind = "small_group"
    campus_id: UUID | None = None
    leader_id: UUID | None = None


class GroupUpdate(ApiModel):
    name: Name | None = None
    description: Text500 | None = None
    kind: GroupKind | None = None
    campus_id: UUID | None = None
    leader_id: UUID | None = None


class GroupMember(ApiModel):
    profile_id: UUID
    display_name: str
    role: Literal["member", "leader"]


class GroupMemberAdd(ApiModel):
    profile_id: UUID
    role: Literal["member", "leader"] = "member"


class AttendanceRecord(ApiModel):
    profile_id: UUID
    display_name: str
    source: Literal["live", "manual"]
    joined_at: datetime
    left_at: datetime | None = None
    duration_seconds: int = 0
    note: str | None = None


class AttendanceMark(ApiModel):
    profile_id: UUID
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None


class SessionAttendance(ApiModel):
    session_id: UUID
    title: str
    starts_at: datetime
    status: str
    attendees: int


class AttendanceReport(ApiModel):
    """Counts only: computed from attendance rows, never estimated."""

    sessions: list[SessionAttendance]
    total_attendances: int
    unique_attendees: int
    active_members: int
