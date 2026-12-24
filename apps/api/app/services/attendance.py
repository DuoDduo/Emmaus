"""Who came to a session, and church attendance reports, for members and guests.

Members have one `attendance` row per session; guests keep theirs on `session_guests`.
Rows are written from:
  - joining in the app (sessions.join_session, guests.join) and LiveKit
    `participant_joined`: the person is in the room (`last_joined_at` is set)
  - LiveKit `participant_left`: the time since they came in is added to
    `duration_seconds`, so time away between visits is not counted
  - the session ending: anyone still marked in the room is closed at that moment,
    which also covers a missed `participant_left`
  - a leader marking a member present by hand (source 'manual', audited by the route)

Reports only count rows; nothing is estimated. A session counts as held when it went
live or ended, or when anyone was recorded at it.
"""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.core.errors import AppError, not_found
from app.core.identity import guest_identity, parse_identity
from app.core.rows import all_rows, chunks
from app.schemas.church_structure import (
    AbsentMember,
    AttendanceRecord,
    AttendanceReport,
    GuestAttendance,
    PeopleAttendanceReport,
    PersonAttendance,
    PersonAttendanceHistory,
    PersonSessionAttendance,
    SessionAttendance,
    SessionAttendanceDetail,
)
from app.services.structure import require_active_member


def _parse(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _iso(at: datetime) -> str:
    return at.astimezone(UTC).isoformat()


# --- Arrivals and departures (pure) ---------------------------------------------------------


def arrival(row: dict[str, Any], at: datetime) -> dict[str, Any] | None:
    """What changes when someone comes into the room. None if they are already in."""
    if row.get("last_joined_at"):
        return None
    update: dict[str, Any] = {
        "last_joined_at": _iso(at),
        "left_at": None,
        "visits": (row.get("visits") or 0) + 1,
    }
    if not row.get("joined_at"):
        update["joined_at"] = _iso(at)
    return update


def departure(row: dict[str, Any], at: datetime) -> dict[str, Any] | None:
    """What changes when someone leaves. None if they were not in the room."""
    duration = row.get("duration_seconds") or 0
    if row.get("last_joined_at"):
        seconds = max(0, int((at - _parse(row["last_joined_at"])).total_seconds()))
        return {
            "left_at": _iso(at),
            "last_joined_at": None,
            "duration_seconds": duration + seconds,
        }
    # Rows written before visits were tracked: in the room from joined_at until left_at.
    if row.get("source", "live") == "live" and row.get("joined_at") and not row.get("left_at"):
        seconds = max(0, int((at - _parse(row["joined_at"])).total_seconds()))
        return {"left_at": _iso(at), "duration_seconds": seconds}
    return None


def time_in_room(row: dict[str, Any], now: datetime) -> int:
    """Seconds in the room so far, counting the current visit."""
    seconds = row.get("duration_seconds") or 0
    if row.get("last_joined_at"):
        seconds += max(0, int((now - _parse(row["last_joined_at"])).total_seconds()))
    return seconds


# --- Writing ---------------------------------------------------------------------------------


async def _session_by_room(db: AsyncClient, room_name: str) -> dict[str, Any] | None:
    result = await (
        db.table("sessions").select("id, org_id").eq("room_name", room_name).limit(1).execute()
    )
    return result.data[0] if result.data else None


async def _row(db: AsyncClient, session_id: str, profile_id: str) -> dict[str, Any] | None:
    result = await (
        db.table("attendance")
        .select("*")
        .eq("session_id", session_id)
        .eq("profile_id", profile_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _guest_row(db: AsyncClient, session_id: str, guest_id: str) -> dict[str, Any] | None:
    result = await (
        db.table("session_guests")
        .select("*")
        .eq("session_id", session_id)
        .eq("id", guest_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


async def _update_member(
    db: AsyncClient, session_id: str, profile_id: str, values: dict[str, Any]
) -> None:
    await (
        db.table("attendance")
        .update(values)
        .eq("session_id", session_id)
        .eq("profile_id", profile_id)
        .execute()
    )


async def _update_guest(db: AsyncClient, guest_id: str, values: dict[str, Any]) -> None:
    await db.table("session_guests").update(values).eq("id", guest_id).execute()


async def member_arrived(
    db: AsyncClient, session: dict[str, Any], profile_id: UUID | str, at: datetime
) -> None:
    """A member is in the room (joined in the app, or LiveKit says so)."""
    session_id, member = str(session["id"]), str(profile_id)
    existing = await _row(db, session_id, member)
    if not existing:
        await (
            db.table("attendance")
            .upsert(
                {
                    "session_id": session_id,
                    "profile_id": member,
                    "org_id": str(session["org_id"]),
                    "joined_at": _iso(at),
                    "last_joined_at": _iso(at),
                    "visits": 1,
                    "source": "live",
                },
                on_conflict="session_id,profile_id",
                ignore_duplicates=True,
            )
            .execute()
        )
        return
    update = arrival(existing, at)
    if update:
        await _update_member(db, session_id, member, {**update, "source": "live"})


async def guest_arrived(db: AsyncClient, guest: dict[str, Any], at: datetime) -> None:
    update = arrival(guest, at)
    if update:
        await _update_guest(db, str(guest["id"]), update)


async def record_join(db: AsyncClient, room_name: str, identity: str, at: datetime) -> bool:
    """LiveKit `participant_joined`. Returns False when the event is not one of ours."""
    session = await _session_by_room(db, room_name)
    if not session:
        return False
    try:
        kind, person = parse_identity(identity)
    except AppError:
        return False  # an egress recorder or another bot
    if kind == "member":
        await member_arrived(db, session, person, at)
        return True
    guest = await _guest_row(db, session["id"], str(person))
    if not guest:
        return False
    await guest_arrived(db, guest, at)
    return True


async def record_leave(db: AsyncClient, room_name: str, identity: str, at: datetime) -> bool:
    """LiveKit `participant_left`: adds the time since they came in."""
    session = await _session_by_room(db, room_name)
    if not session:
        return False
    try:
        kind, person = parse_identity(identity)
    except AppError:
        return False
    if kind == "member":
        existing = await _row(db, session["id"], str(person))
        update = departure(existing, at) if existing else None
        if update:
            await _update_member(db, session["id"], str(person), update)
        return existing is not None
    guest = await _guest_row(db, session["id"], str(person))
    update = departure(guest, at) if guest else None
    if update:
        await _update_guest(db, str(person), update)
    return guest is not None


async def close_open(db: AsyncClient, session_id: UUID | str, at: datetime | None = None) -> int:
    """The session is over: everyone still marked in the room leaves now. Returns how
    many were closed."""
    at = at or datetime.now(UTC)
    closed = 0
    members = await all_rows(
        lambda: db.table("attendance").select("*").eq("session_id", str(session_id)),
        "profile_id",
    )
    for row in members:
        update = departure(row, at)
        if update:
            await _update_member(db, str(session_id), row["profile_id"], update)
            closed += 1
    guests = await all_rows(
        lambda: db.table("session_guests").select("*").eq("session_id", str(session_id)), "id"
    )
    for row in guests:
        update = departure(row, at) if row.get("last_joined_at") else None
        if update:
            await _update_guest(db, row["id"], update)
            closed += 1
    return closed


# --- Reading one session ----------------------------------------------------------------------


async def _active_members(db: AsyncClient, org_id: UUID) -> list[dict[str, Any]]:
    return await all_rows(
        lambda: (
            db.table("organization_members")
            .select("profile_id, role, joined_at, profiles!profile_id(display_name)")
            .eq("org_id", str(org_id))
            .eq("status", "active")
        ),
        "profile_id",
    )


def _name(row: dict[str, Any], fallback: str = "Member") -> str:
    return (row.get("profiles") or {}).get("display_name") or fallback


async def _group_members(db: AsyncClient, group_ids: list[str]) -> dict[str, set[str]]:
    """Group id -> member profile ids."""
    members: dict[str, set[str]] = {}
    for ids in chunks(group_ids):
        rows = await all_rows(
            lambda ids=ids: (
                db.table("group_members").select("group_id, profile_id").in_("group_id", ids)
            ),
            "group_id",
            "profile_id",
        )
        for row in rows:
            members.setdefault(row["group_id"], set()).add(row["profile_id"])
    return members


async def session_detail(
    db: AsyncClient, org_id: UUID, session: dict[str, Any], now: datetime | None = None
) -> SessionAttendanceDetail:
    now = now or datetime.now(UTC)
    session_id = str(session["id"])
    rows = await all_rows(
        lambda: (
            db.table("attendance")
            .select("*, profiles!profile_id(display_name)")
            .eq("org_id", str(org_id))
            .eq("session_id", session_id)
        ),
        "profile_id",
    )
    present = [
        AttendanceRecord(
            profile_id=row["profile_id"],
            display_name=_name(row),
            source=row.get("source") or "live",
            joined_at=row["joined_at"],
            left_at=row.get("left_at"),
            duration_seconds=time_in_room(row, now),
            visits=row.get("visits") or 1,
            here_now=bool(row.get("last_joined_at")),
            note=row.get("note"),
        )
        for row in rows
    ]
    guests = await all_rows(
        lambda: db.table("session_guests").select("*").eq("session_id", session_id), "id"
    )
    present += [
        AttendanceRecord(
            profile_id=guest_identity(row["id"]),
            display_name=row["display_name"],
            is_guest=True,
            email=row["email"],
            source="live",
            joined_at=row["joined_at"],
            left_at=row.get("left_at"),
            duration_seconds=time_in_room(row, now),
            visits=row.get("visits") or 1,
            here_now=bool(row.get("last_joined_at")),
        )
        for row in guests
        if row.get("joined_at")
    ]
    present.sort(key=lambda record: (record.is_guest, record.display_name.lower()))

    members = await _active_members(db, org_id)
    group_id = session.get("group_id")
    if group_id:
        group = (await _group_members(db, [str(group_id)])).get(str(group_id), set())
        members = [m for m in members if m["profile_id"] in group]
    came = {record.profile_id for record in present}
    absent = sorted(
        (
            AbsentMember(profile_id=m["profile_id"], display_name=_name(m))
            for m in members
            if m["profile_id"] not in came
        ),
        key=lambda person: person.display_name.lower(),
    )
    return SessionAttendanceDetail(present=present, absent=absent, expected=len(members))


async def mark_present(
    db: AsyncClient,
    org_id: UUID,
    session: dict[str, Any],
    profile_id: UUID,
    leader_id: UUID,
    note: str | None,
) -> None:
    """A leader records someone as present, e.g. at an in-person service."""
    if session["status"] == "cancelled":
        raise AppError(409, "This session was cancelled")
    await require_active_member(db, org_id, profile_id)
    if await _row(db, session["id"], str(profile_id)):
        raise AppError(409, "Already marked present")
    await (
        db.table("attendance")
        .insert(
            {
                "session_id": session["id"],
                "profile_id": str(profile_id),
                "org_id": str(org_id),
                "joined_at": session["starts_at"],
                "source": "manual",
                "marked_by": str(leader_id),
                "note": note,
            }
        )
        .execute()
    )


async def unmark(db: AsyncClient, org_id: UUID, session_id: UUID, profile_id: UUID) -> None:
    result = await (
        db.table("attendance")
        .delete()
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("profile_id", str(profile_id))
        .execute()
    )
    if not result.data:
        raise not_found("Attendance record")


# --- Reports -----------------------------------------------------------------------------------


def _check_range(since: datetime, until: datetime) -> None:
    if until <= since:
        raise AppError(422, "The end of the range must be after the start")


async def _sessions_in(
    db: AsyncClient, org_id: UUID, since: datetime, until: datetime
) -> list[dict[str, Any]]:
    return await all_rows(
        lambda: (
            db.table("sessions")
            .select("id, title, starts_at, status, group_id")
            .eq("org_id", str(org_id))
            .gte("starts_at", _iso(since))
            .lt("starts_at", _iso(until))
            .neq("status", "cancelled")
        ),
        "starts_at",
        "id",
    )


async def _attendance_for(
    db: AsyncClient, org_id: UUID, session_ids: list[str]
) -> list[dict[str, Any]]:
    columns = (
        "session_id, profile_id, source, joined_at, left_at, duration_seconds, last_joined_at"
    )
    rows: list[dict[str, Any]] = []
    for ids in chunks(session_ids):
        rows += await all_rows(
            lambda ids=ids: (
                db.table("attendance")
                .select(columns)
                .eq("org_id", str(org_id))
                .in_("session_id", ids)
            ),
            "session_id",
            "profile_id",
        )
    return rows


async def _guests_for(db: AsyncClient, session_ids: list[str]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for ids in chunks(session_ids):
        rows += await all_rows(
            lambda ids=ids: db.table("session_guests").select("*").in_("session_id", ids), "id"
        )
    return [row for row in rows if row.get("joined_at")]


def _held(
    sessions: list[dict[str, Any]], recorded: set[str], now: datetime
) -> list[dict[str, Any]]:
    return [
        s
        for s in sessions
        if _parse(s["starts_at"]) <= now
        and (s["status"] in ("live", "ended") or s["id"] in recorded)
    ]


async def report(
    db: AsyncClient, org_id: UUID, since: datetime, until: datetime
) -> AttendanceReport:
    """Per-session counts for sessions starting in [since, until), plus totals."""
    _check_range(since, until)
    sessions = await _sessions_in(db, org_id, since, until)
    ids = [row["id"] for row in sessions]
    rows = await _attendance_for(db, org_id, ids)
    guests = await _guests_for(db, ids)
    per_session: dict[str, int] = {}
    for row in [*rows, *guests]:
        per_session[row["session_id"]] = per_session.get(row["session_id"], 0) + 1
    members = await _active_members(db, org_id)
    return AttendanceReport(
        sessions=[
            SessionAttendance(
                session_id=row["id"],
                title=row["title"],
                starts_at=row["starts_at"],
                status=row["status"],
                attendees=per_session.get(row["id"], 0),
            )
            for row in sessions
        ],
        total_attendances=len(rows),
        unique_attendees=len({row["profile_id"] for row in rows}),
        active_members=len(members),
        guest_visits=len(guests),
    )


def _expected_for(
    member: dict[str, Any], held: list[dict[str, Any]], groups: dict[str, set[str]]
) -> list[dict[str, Any]]:
    """Sessions held for this member: church-wide ones and their groups' ones, from the
    day they joined the church."""
    joined = _parse(member["joined_at"]).date() if member.get("joined_at") else None
    expected = []
    for session in held:
        if joined and _parse(session["starts_at"]).date() < joined:
            continue
        group = session.get("group_id")
        if group and member["profile_id"] not in groups.get(group, set()):
            continue
        expected.append(session)
    return expected


async def _period(
    db: AsyncClient, org_id: UUID, since: datetime, until: datetime, now: datetime
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], dict]:
    """Sessions held in the period, their member rows and guest rows, and group members."""
    _check_range(since, until)
    sessions = await _sessions_in(db, org_id, since, until)
    ids = [s["id"] for s in sessions]
    rows = await _attendance_for(db, org_id, ids)
    guest_rows = await _guests_for(db, ids)
    held = _held(sessions, {r["session_id"] for r in [*rows, *guest_rows]}, now)
    held_ids = {s["id"] for s in held}
    groups = await _group_members(db, sorted({s["group_id"] for s in held if s.get("group_id")}))
    rows = [r for r in rows if r["session_id"] in held_ids]
    guest_rows = [r for r in guest_rows if r["session_id"] in held_ids]
    return held, rows, guest_rows, groups


async def people(
    db: AsyncClient, org_id: UUID, since: datetime, until: datetime, now: datetime | None = None
) -> PeopleAttendanceReport:
    """Each active member's attendance over the period, and every guest who came."""
    now = now or datetime.now(UTC)
    held, rows, guest_rows, groups = await _period(db, org_id, since, until, now)
    by_person: dict[str, dict[str, dict[str, Any]]] = {}
    for row in rows:
        by_person.setdefault(row["profile_id"], {})[row["session_id"]] = row

    members = []
    for member in await _active_members(db, org_id):
        came = by_person.get(member["profile_id"], {})
        expected = _expected_for(member, held, groups)
        counted = {s["id"] for s in expected} | set(came)
        missed = 0
        for session in reversed(expected):
            if session["id"] in came:
                break
            missed += 1
        attended = [s for s in held if s["id"] in came]
        members.append(
            PersonAttendance(
                profile_id=member["profile_id"],
                display_name=_name(member),
                role=member["role"],
                attended=len(came),
                expected=len(counted),
                rate=round(100 * len(came) / len(counted)) if counted else 0,
                missed_in_a_row=missed,
                last_attended_at=attended[-1]["starts_at"] if attended else None,
                minutes=sum(time_in_room(r, now) for r in came.values()) // 60,
            )
        )
    members.sort(key=lambda person: person.display_name.lower())

    by_id = {s["id"]: s for s in held}
    by_email: dict[str, list[dict[str, Any]]] = {}
    for row in guest_rows:
        by_email.setdefault(row["email"].lower(), []).append(row)
    guests = []
    for visits in by_email.values():
        visits.sort(key=lambda row: _parse(by_id[row["session_id"]]["starts_at"]))
        latest = visits[-1]
        guests.append(
            GuestAttendance(
                display_name=latest["display_name"],
                email=latest["email"],
                visits=len(visits),
                last_visit_at=by_id[latest["session_id"]]["starts_at"],
                sessions=[by_id[row["session_id"]]["title"] for row in visits],
            )
        )
    guests.sort(key=lambda guest: guest.last_visit_at, reverse=True)
    return PeopleAttendanceReport(held_sessions=len(held), members=members, guests=guests)


async def history(
    db: AsyncClient,
    org_id: UUID,
    profile_id: UUID,
    since: datetime,
    until: datetime,
    now: datetime | None = None,
) -> PersonAttendanceHistory:
    """One member's sessions over the period: each one held for them, and whether they
    came, newest first."""
    now = now or datetime.now(UTC)
    member = next(
        (m for m in await _active_members(db, org_id) if m["profile_id"] == str(profile_id)),
        None,
    )
    if not member:
        raise not_found("Member")
    held, rows, _guests, groups = await _period(db, org_id, since, until, now)
    expected = {s["id"] for s in _expected_for(member, held, groups)}
    came = {r["session_id"]: r for r in rows if r["profile_id"] == str(profile_id)}
    entries = []
    for session in held:
        if session["id"] not in expected and session["id"] not in came:
            continue
        row = came.get(session["id"])
        entries.append(
            PersonSessionAttendance(
                session_id=session["id"],
                title=session["title"],
                starts_at=session["starts_at"],
                expected=session["id"] in expected,
                attended=row is not None,
                source=(row.get("source") or "live") if row else None,
                joined_at=row["joined_at"] if row else None,
                left_at=row.get("left_at") if row else None,
                duration_seconds=time_in_room(row, now) if row else 0,
            )
        )
    entries.reverse()
    return PersonAttendanceHistory(
        profile_id=profile_id, display_name=_name(member), sessions=entries
    )
