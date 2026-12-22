"""Emmaus staff and their teams, managed from the staff console.

Roles, lowest first: viewer (reads everything), agent (also answers support and works
errors), admin (also acts on churches and accounts and runs teams), owner (also adds,
changes and removes staff). There is always at least one owner.
"""

import asyncio
import logging
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.constants import UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.schemas.console import (
    StaffAdd,
    StaffMe,
    StaffMember,
    StaffUpdate,
    Team,
    TeamCreate,
    TeamRef,
    TeamUpdate,
)
from app.services import audit

OPEN = ("open", "pending")
logger = logging.getLogger(__name__)


async def profiles_by_id(db: AsyncClient, ids: list[str]) -> dict[str, dict[str, Any]]:
    """id -> {id, display_name, email} for the given profile ids."""
    wanted = sorted({str(i) for i in ids if i})
    if not wanted:
        return {}
    result = await (
        db.table("profiles").select("id, display_name, email").in_("id", wanted).execute()
    )
    return {str(row["id"]): row for row in result.data}


async def teams_by_id(db: AsyncClient) -> dict[str, dict[str, Any]]:
    result = await db.table("staff_teams").select("id, name, description").execute()
    return {str(row["id"]): row for row in result.data}


async def _memberships(db: AsyncClient) -> list[dict[str, Any]]:
    result = await db.table("staff_team_members").select("team_id, profile_id").execute()
    return result.data


async def _open_ticket_counts(db: AsyncClient) -> tuple[dict[str, int], dict[str, int]]:
    """Open tickets per assignee and per team."""
    result = await (
        db.table("support_tickets").select("assignee_id, team_id").in_("status", OPEN).execute()
    )
    by_person: dict[str, int] = {}
    by_team: dict[str, int] = {}
    for row in result.data:
        if row.get("assignee_id"):
            key = str(row["assignee_id"])
            by_person[key] = by_person.get(key, 0) + 1
        if row.get("team_id"):
            key = str(row["team_id"])
            by_team[key] = by_team.get(key, 0) + 1
    return by_person, by_team


async def _factors(db: AsyncClient, profile_id: str) -> list[Any]:
    """Their two-step sign-in methods, from Supabase Auth (verified and not)."""
    return list(await db.auth.admin.mfa.list_factors({"user_id": profile_id}))


async def two_step_on(db: AsyncClient, profile_id: str) -> bool | None:
    """True if they have a verified authenticator app; None if Supabase can't be asked."""
    try:
        factors = await _factors(db, profile_id)
    except Exception:
        logger.warning("Could not read two-step sign-in for %s", profile_id, exc_info=True)
        return None
    return any(getattr(f, "status", None) == "verified" for f in factors)


async def list_staff(db: AsyncClient) -> list[StaffMember]:
    rows = (await db.table("platform_admins").select("*").execute()).data
    people = await profiles_by_id(db, [row["profile_id"] for row in rows])
    two_step = await asyncio.gather(*(two_step_on(db, str(r["profile_id"])) for r in rows))
    teams = await teams_by_id(db)
    memberships = await _memberships(db)
    open_by_person, _ = await _open_ticket_counts(db)
    staff = []
    for row, has_two_step in zip(rows, two_step, strict=True):
        pid = str(row["profile_id"])
        person = people.get(pid, {})
        staff.append(
            StaffMember(
                profile_id=row["profile_id"],
                display_name=person.get("display_name") or "Staff member",
                email=person.get("email"),
                role=row.get("role") or "owner",
                title=row.get("title"),
                granted_at=row.get("granted_at"),
                teams=sorted(
                    (
                        TeamRef(id=m["team_id"], name=teams[str(m["team_id"])]["name"])
                        for m in memberships
                        if str(m["profile_id"]) == pid and str(m["team_id"]) in teams
                    ),
                    key=lambda team: team.name.lower(),
                ),
                open_tickets=open_by_person.get(pid, 0),
                two_step_on=has_two_step,
            )
        )
    order = {"owner": 0, "admin": 1, "agent": 2, "viewer": 3}
    return sorted(staff, key=lambda s: (order.get(s.role, 9), s.display_name.lower()))


async def me(db: AsyncClient, profile_id: UUID, aal: str) -> StaffMe:
    for member in await list_staff(db):
        if member.profile_id == profile_id:
            return StaffMe(**member.model_dump(), two_step_done=aal == "aal2")
    raise AppError(403, "This area is for Emmaus platform staff")


async def _owners(db: AsyncClient) -> list[str]:
    result = await db.table("platform_admins").select("profile_id, role").execute()
    return [str(r["profile_id"]) for r in result.data if (r.get("role") or "owner") == "owner"]


async def _set_teams(db: AsyncClient, profile_id: str, team_ids: list[UUID]) -> None:
    teams = await teams_by_id(db)
    wanted = {str(t) for t in team_ids}
    unknown = wanted - set(teams)
    if unknown:
        raise AppError(422, "One of those teams no longer exists")
    await db.table("staff_team_members").delete().eq("profile_id", profile_id).execute()
    if wanted:
        await (
            db.table("staff_team_members")
            .insert([{"team_id": t, "profile_id": profile_id} for t in sorted(wanted)])
            .execute()
        )


async def add_staff(db: AsyncClient, actor_id: UUID, data: StaffAdd) -> StaffMember:
    """Adds someone who already has an Emmaus account, found by their sign-in email."""
    email = data.email.strip().lower()
    found = await db.table("profiles").select("id, email").eq("email", email).limit(1).execute()
    if not found.data:
        raise AppError(
            404, "No Emmaus account uses that email. Ask them to sign up first, then add them."
        )
    profile_id = str(found.data[0]["id"])
    existing = await (
        db.table("platform_admins").select("profile_id").eq("profile_id", profile_id).execute()
    )
    if existing.data:
        raise AppError(409, "That person is already on the staff list")
    try:
        await (
            db.table("platform_admins")
            .insert(
                {
                    "profile_id": profile_id,
                    "role": data.role,
                    "title": data.title,
                    "added_by": str(actor_id),
                }
            )
            .execute()
        )
    except APIError as exc:
        if exc.code == UNIQUE_VIOLATION:
            raise AppError(409, "That person is already on the staff list") from exc
        raise
    if data.team_ids:
        await _set_teams(db, profile_id, data.team_ids)
    await audit.record(
        db,
        org_id=None,
        actor_id=actor_id,
        action="staff.added",
        target_type="profile",
        target_id=profile_id,
        metadata={"role": data.role},
    )
    return next(s for s in await list_staff(db) if str(s.profile_id) == profile_id)


async def update_staff(
    db: AsyncClient, actor_id: UUID, profile_id: UUID, data: StaffUpdate
) -> StaffMember:
    pid = str(profile_id)
    row = await db.table("platform_admins").select("*").eq("profile_id", pid).execute()
    if not row.data:
        raise not_found("Staff member")
    values: dict[str, Any] = {}
    if data.role is not None and data.role != (row.data[0].get("role") or "owner"):
        owners = await _owners(db)
        if pid in owners and data.role != "owner" and len(owners) == 1:
            raise AppError(409, "Emmaus needs at least one owner. Make someone else owner first.")
        values["role"] = data.role
    if "title" in data.model_fields_set:
        values["title"] = data.title or None
    if values:
        await db.table("platform_admins").update(values).eq("profile_id", pid).execute()
    if data.team_ids is not None:
        await _set_teams(db, pid, data.team_ids)
    await audit.record(
        db,
        org_id=None,
        actor_id=actor_id,
        action="staff.updated",
        target_type="profile",
        target_id=pid,
        metadata={
            **({"role": values["role"]} if "role" in values else {}),
            **({"teams": len(data.team_ids)} if data.team_ids is not None else {}),
        },
    )
    return next(s for s in await list_staff(db) if str(s.profile_id) == pid)


async def remove_staff(db: AsyncClient, actor_id: UUID, profile_id: UUID) -> None:
    pid = str(profile_id)
    row = await db.table("platform_admins").select("profile_id").eq("profile_id", pid).execute()
    if not row.data:
        raise not_found("Staff member")
    owners = await _owners(db)
    if pid in owners and len(owners) == 1:
        raise AppError(409, "Emmaus needs at least one owner. Make someone else owner first.")
    # Their open tickets and errors go back to the team queue.
    await (
        db.table("support_tickets")
        .update({"assignee_id": None})
        .eq("assignee_id", pid)
        .in_("status", OPEN)
        .execute()
    )
    await (
        db.table("app_errors")
        .update({"assignee_id": None})
        .eq("assignee_id", pid)
        .in_("status", ("new", "investigating"))
        .execute()
    )
    await db.table("staff_team_members").delete().eq("profile_id", pid).execute()
    await db.table("platform_admins").delete().eq("profile_id", pid).execute()
    await audit.record(
        db,
        org_id=None,
        actor_id=actor_id,
        action="staff.removed",
        target_type="profile",
        target_id=pid,
    )


# --- Teams ---------------------------------------------------------------------------------


async def list_teams(db: AsyncClient) -> list[Team]:
    teams = await teams_by_id(db)
    memberships = await _memberships(db)
    people = await profiles_by_id(db, [m["profile_id"] for m in memberships])
    _, open_by_team = await _open_ticket_counts(db)
    result = []
    for tid, row in teams.items():
        members = [
            TeamRef(
                id=m["profile_id"],
                name=people.get(str(m["profile_id"]), {}).get("display_name") or "Staff member",
            )
            for m in memberships
            if str(m["team_id"]) == tid
        ]
        result.append(
            Team(
                id=row["id"],
                name=row["name"],
                description=row.get("description"),
                members=sorted(members, key=lambda m: m.name.lower()),
                open_tickets=open_by_team.get(tid, 0),
            )
        )
    return sorted(result, key=lambda t: t.name.lower())


async def create_team(db: AsyncClient, actor_id: UUID, data: TeamCreate) -> Team:
    try:
        row = (
            await db.table("staff_teams")
            .insert({"name": data.name, "description": data.description})
            .execute()
        ).data[0]
    except APIError as exc:
        if exc.code == UNIQUE_VIOLATION:
            raise AppError(409, "There is already a team with that name") from exc
        raise
    await audit.record(
        db, org_id=None, actor_id=actor_id, action="team.created", target_type="team",
        target_id=row["id"], metadata={"name": data.name},
    )  # fmt: skip
    return next(t for t in await list_teams(db) if str(t.id) == str(row["id"]))


async def update_team(db: AsyncClient, actor_id: UUID, team_id: UUID, data: TeamUpdate) -> Team:
    values = data.model_dump(exclude_unset=True)
    found = await db.table("staff_teams").select("id").eq("id", str(team_id)).execute()
    if not found.data:
        raise not_found("Team")
    if values:
        try:
            await db.table("staff_teams").update(values).eq("id", str(team_id)).execute()
        except APIError as exc:
            if exc.code == UNIQUE_VIOLATION:
                raise AppError(409, "There is already a team with that name") from exc
            raise
    await audit.record(
        db, org_id=None, actor_id=actor_id, action="team.updated", target_type="team",
        target_id=team_id,
    )  # fmt: skip
    return next(t for t in await list_teams(db) if t.id == team_id)


async def delete_team(db: AsyncClient, actor_id: UUID, team_id: UUID) -> None:
    found = await db.table("staff_teams").select("id").eq("id", str(team_id)).execute()
    if not found.data:
        raise not_found("Team")
    # Its tickets and errors stay, without a team.
    await (
        db.table("support_tickets").update({"team_id": None}).eq("team_id", str(team_id)).execute()
    )
    await db.table("app_errors").update({"team_id": None}).eq("team_id", str(team_id)).execute()
    await db.table("staff_team_members").delete().eq("team_id", str(team_id)).execute()
    await db.table("staff_teams").delete().eq("id", str(team_id)).execute()
    await audit.record(
        db, org_id=None, actor_id=actor_id, action="team.deleted", target_type="team",
        target_id=team_id,
    )  # fmt: skip


async def team_ids_of(db: AsyncClient, profile_id: UUID) -> list[str]:
    result = await (
        db.table("staff_team_members")
        .select("team_id")
        .eq("profile_id", str(profile_id))
        .execute()
    )
    return [str(row["team_id"]) for row in result.data]


async def is_staff(db: AsyncClient, profile_id: UUID | str) -> bool:
    found = await (
        db.table("platform_admins")
        .select("profile_id")
        .eq("profile_id", str(profile_id))
        .execute()
    )
    return bool(found.data)


async def alert_recipients(
    db: AsyncClient, team_name: str = "Engineering"
) -> list[dict[str, Any]]:
    """Owners, admins and members of the named team: who hears about new errors."""
    rows = (await db.table("platform_admins").select("profile_id, role").execute()).data
    ids = {str(r["profile_id"]) for r in rows if (r.get("role") or "owner") in ("owner", "admin")}
    teams = await teams_by_id(db)
    team = next((tid for tid, t in teams.items() if t["name"] == team_name), None)
    if team:
        ids |= {str(m["profile_id"]) for m in await _memberships(db) if str(m["team_id"]) == team}
    people = await profiles_by_id(db, sorted(ids))
    return [p for p in people.values() if p.get("email")]


async def reset_two_step(db: AsyncClient, actor_id: UUID, profile_id: UUID) -> None:
    """Removes someone's authenticator app (a lost or new phone), so they set it up again
    the next time they open the console. Owners only; never your own."""
    pid = str(profile_id)
    if pid == str(actor_id):
        raise AppError(409, "Ask another owner to reset your own two-step sign-in")
    row = await db.table("platform_admins").select("profile_id").eq("profile_id", pid).execute()
    if not row.data:
        raise not_found("Staff member")
    for factor in await _factors(db, pid):
        await db.auth.admin.mfa.delete_factor({"id": factor.id, "user_id": pid})
    await audit.record(
        db,
        org_id=None,
        actor_id=actor_id,
        action="staff.two_step_reset",
        target_type="profile",
        target_id=pid,
    )
