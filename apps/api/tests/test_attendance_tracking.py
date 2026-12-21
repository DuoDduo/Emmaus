"""Attendance you can follow: time in the room across visits, guests, who did not come,
each member's record over a period, and the session closing everyone out when it ends."""

import asyncio
from datetime import UTC, datetime, timedelta

from app.services import attendance
from tests.test_guests import ask, grace_session, guest_call, link
from tests.test_tenancy import (
    ADMIN,
    GRACE,
    MEMBER,
    OUTSIDER,
    OWNER,
    PASTOR,
    SESSION_GRACE,
)

BASE = "/orgs/grace"
ROOM = "room_5a00"
PEOPLE = f"{BASE}/reports/attendance/people"


def run(coro):
    return asyncio.run(coro)


def member_row(db, person=MEMBER) -> dict:
    return next(r for r in db.tables["attendance"] if r["profile_id"] == str(person.id))


def held_yesterday(db) -> datetime:
    """Makes the Grace study a session that happened yesterday."""
    start = datetime.now(UTC) - timedelta(days=1)
    grace_session(db).update({"starts_at": start.isoformat(), "status": "ended"})
    return start


def period() -> dict:
    now = datetime.now(UTC)
    return {"since": (now - timedelta(days=7)).isoformat(), "until": now.isoformat()}


def test_time_away_between_visits_is_not_counted(db) -> None:
    start = datetime.now(UTC)
    run(attendance.record_join(db, ROOM, str(MEMBER.id), start))
    run(attendance.record_leave(db, ROOM, str(MEMBER.id), start + timedelta(minutes=10)))
    run(attendance.record_join(db, ROOM, str(MEMBER.id), start + timedelta(minutes=30)))
    run(attendance.record_leave(db, ROOM, str(MEMBER.id), start + timedelta(minutes=35)))
    row = member_row(db)
    assert row["duration_seconds"] == 15 * 60
    assert row["visits"] == 2
    assert row["last_joined_at"] is None


def test_joining_in_the_app_and_livekit_count_once(as_user, db) -> None:
    grace_session(db).update({"waiting_room": False, "status": "live"})
    assert as_user(MEMBER).post(f"{BASE}/sessions/{SESSION_GRACE}/join").status_code == 200
    run(attendance.record_join(db, ROOM, str(MEMBER.id), datetime.now(UTC)))
    assert len(db.tables["attendance"]) == 1
    assert member_row(db)["visits"] == 1


def test_ending_the_session_closes_everyone_still_in_the_room(as_user, db) -> None:
    grace_session(db)["status"] = "live"
    run(attendance.record_join(db, ROOM, str(MEMBER.id), datetime.now(UTC) - timedelta(hours=1)))
    assert as_user(PASTOR).post(f"{BASE}/sessions/{SESSION_GRACE}/end").status_code == 204
    row = member_row(db)
    assert row["last_joined_at"] is None and row["left_at"]
    assert 59 * 60 <= row["duration_seconds"] <= 61 * 60


def test_guests_are_counted_with_their_name_and_email(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    guest = ask(as_user(OUTSIDER), token, name="Tunde", email="tunde@example.com").json()
    assert guest_call(as_user(OUTSIDER), token, guest, "/join").status_code == 200
    identity = f"guest_{guest['guestId']}"
    later = datetime.now(UTC) + timedelta(minutes=20)
    assert run(attendance.record_leave(db, ROOM, identity, later))

    detail = as_user(PASTOR).get(f"{BASE}/sessions/{SESSION_GRACE}/attendance").json()
    visitor = next(r for r in detail["present"] if r["isGuest"])
    assert visitor["displayName"] == "Tunde" and visitor["email"] == "tunde@example.com"
    assert visitor["profileId"] == identity
    assert 19 * 60 <= visitor["durationSeconds"] <= 21 * 60


def test_the_session_shows_who_did_not_come(as_user, db) -> None:
    run(attendance.record_join(db, ROOM, str(MEMBER.id), datetime.now(UTC)))
    detail = as_user(PASTOR).get(f"{BASE}/sessions/{SESSION_GRACE}/attendance").json()
    assert [r["displayName"] for r in detail["present"]] == [MEMBER.display_name]
    assert detail["present"][0]["hereNow"] is True
    absent = {r["profileId"] for r in detail["absent"]}
    assert absent == {str(OWNER.id), str(ADMIN.id), str(PASTOR.id)}
    assert detail["expected"] == 4


def test_a_group_session_expects_only_the_group(as_user, db) -> None:
    db.tables["groups"].append({"id": "g-1", "org_id": GRACE, "name": "Choir"})
    db.tables.setdefault("group_members", []).append(
        {"group_id": "g-1", "profile_id": str(MEMBER.id), "role": "member"}
    )
    grace_session(db)["group_id"] = "g-1"
    detail = as_user(PASTOR).get(f"{BASE}/sessions/{SESSION_GRACE}/attendance").json()
    assert detail["expected"] == 1
    assert [r["profileId"] for r in detail["absent"]] == [str(MEMBER.id)]


def test_each_members_record_over_a_period(as_user, db) -> None:
    start = held_yesterday(db)
    run(attendance.member_arrived(db, grace_session(db), MEMBER.id, start))
    run(attendance.close_open(db, SESSION_GRACE, start + timedelta(minutes=50)))
    report = as_user(PASTOR).get(PEOPLE, params=period()).json()
    assert report["heldSessions"] == 1
    people = {p["profileId"]: p for p in report["members"]}
    came = people[str(MEMBER.id)]
    assert (came["attended"], came["expected"], came["rate"]) == (1, 1, 100)
    assert came["missedInARow"] == 0 and came["minutes"] == 50
    missed = people[str(PASTOR.id)]
    assert (missed["attended"], missed["rate"], missed["missedInARow"]) == (0, 0, 1)
    assert missed["lastAttendedAt"] is None


def test_sessions_before_someone_joined_are_not_held_against_them(as_user, db) -> None:
    held_yesterday(db)
    newcomer = next(
        m for m in db.tables["organization_members"] if m["profile_id"] == str(MEMBER.id)
    )
    newcomer["joined_at"] = datetime.now(UTC).isoformat()
    people = {
        p["profileId"]: p for p in as_user(PASTOR).get(PEOPLE, params=period()).json()["members"]
    }
    assert people[str(MEMBER.id)]["expected"] == 0


def test_guests_appear_in_the_period_report(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    guest = ask(as_user(OUTSIDER), token, name="Tunde", email="Tunde@Example.com").json()
    guest_call(as_user(OUTSIDER), token, guest, "/join")
    held_yesterday(db)
    guests = as_user(PASTOR).get(PEOPLE, params=period()).json()["guests"]
    assert [(g["displayName"], g["visits"], g["sessions"]) for g in guests] == [
        ("Tunde", 1, ["Grace study"])
    ]


def test_one_members_history(as_user, db) -> None:
    held_yesterday(db)
    path = f"{PEOPLE}/{PASTOR.id}"
    history = as_user(PASTOR).get(path, params=period()).json()
    assert history["displayName"] == PASTOR.display_name
    assert [(s["title"], s["expected"], s["attended"]) for s in history["sessions"]] == [
        ("Grace study", True, False)
    ]
    assert as_user(PASTOR).get(f"{PEOPLE}/{OUTSIDER.id}", params=period()).status_code == 404


def test_only_pastors_see_people_reports(as_user) -> None:
    assert as_user(MEMBER).get(PEOPLE).status_code == 403
    assert as_user(MEMBER).get(f"{PEOPLE}/{MEMBER.id}").status_code == 403
