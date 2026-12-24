"""Churches with more people than Supabase returns in one answer (1,000 rows), and notices
to all of them. The stand-in database cuts answers off at the same number."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

from livekit import api

from app.api.routes import jobs
from app.services import attendance, live_notices, members, notifications, quizzes, sessions
from app.services import reminders as reminder_service
from tests.test_reminders import make_due, remind
from tests.test_tenancy import GRACE, MEMBER, OWNER, PASTOR, SESSION_GRACE

PEOPLE = 1200
URL = "http://localhost:3000"


def run(coro):
    return asyncio.run(coro)


def fill_church(db) -> list[str]:
    ids = [str(uuid.uuid4()) for _ in range(PEOPLE)]
    for number, profile_id in enumerate(ids):
        profile = {"display_name": f"Person {number}", "email": f"p{number}@example.com"}
        db.tables["profiles"].append({"id": profile_id, **profile})
        db.tables["organization_members"].append(
            {
                "org_id": GRACE,
                "profile_id": profile_id,
                "role": "member",
                "status": "active",
                "joined_at": "2026-01-01T00:00:00+00:00",
                "profiles": profile,
            }
        )
    return ids


def test_everyone_is_in_the_directory(db) -> None:
    fill_church(db)
    listed = run(members.list_members(db, uuid.UUID(GRACE), "owner"))
    assert len(listed) == len({member.id for member in listed}) > PEOPLE


def test_attendance_over_a_period_counts_every_row(db) -> None:
    ids = fill_church(db)
    when = datetime.now(UTC).isoformat()
    db.tables["attendance"] = [
        {"org_id": GRACE, "session_id": SESSION_GRACE, "profile_id": pid, "joined_at": when}
        for pid in ids
    ]
    rows = run(attendance._attendance_for(db, uuid.UUID(GRACE), [SESSION_GRACE]))
    assert {row["profile_id"] for row in rows} == set(ids)


def test_quiz_scores_use_every_answer(db) -> None:
    questions = [f"q{number}" for number in range(12)]
    db.tables["quiz_answers"] = [
        {"question_id": question, "profile_id": f"p{person:03}", "points": 1}
        for question in questions
        for person in range(100)
    ]
    assert len(run(quizzes._answers(db, questions))) == 1200


def test_an_announcement_reaches_everyone_in_few_requests(db) -> None:
    ids = fill_church(db)
    quiet, no_email = ids[0], ids[1]
    db.tables["notification_preferences"] = [
        {"org_id": GRACE, "profile_id": quiet, "in_app": False},
        {"org_id": GRACE, "profile_id": no_email, "email_announcements": False},
    ]
    org = next(o for o in db.tables["organizations"] if o["id"] == GRACE)
    requests = 0
    real_table = db.table

    def counted(name: str):
        nonlocal requests
        requests += 1
        return real_table(name)

    db.table = counted
    told = run(notifications.announce(db, org, OWNER.id, "Picnic", "At noon", True, URL))

    assert told > PEOPLE
    in_app = {row["profile_id"] for row in db.tables["notifications"]}
    emailed = {row["profile_id"] for row in db.tables["email_outbox"]}
    assert in_app >= set(ids) - {quiet} and quiet not in in_app
    assert emailed >= set(ids) - {no_email} and no_email not in emailed
    assert requests < 40  # it used to take several for each person


def test_going_live_tells_everyone_but_the_person_who_started_it(db) -> None:
    ids = fill_church(db)
    session = {"id": SESSION_GRACE, "org_id": GRACE, "title": "Study", "group_id": None}
    run(live_notices.notify_live(db, session, PASTOR.id, URL))
    told = {row["profile_id"] for row in db.tables["notifications"]}
    assert told >= set(ids) and str(PASTOR.id) not in told


def test_leaving_a_church_gives_up_its_groups_only(as_user, db, fakes) -> None:
    db.tables["groups"] = [{"id": "g1", "org_id": GRACE}, {"id": "g2", "org_id": "another"}]
    person, other = str(MEMBER.id), str(PASTOR.id)
    db.tables["group_members"] = [
        {"group_id": group, "profile_id": who} for group in ("g1", "g2") for who in (person, other)
    ]
    assert as_user(OWNER).delete(f"/orgs/grace/members/{person}").status_code == 204
    left = {(row["group_id"], row["profile_id"]) for row in db.tables["group_members"]}
    assert left == {("g2", person), ("g1", other), ("g2", other)}


def test_suspended_members_get_no_reminder(as_user, db) -> None:
    remind(as_user)
    make_due(db)
    for row in db.tables["organization_members"]:
        if row["profile_id"] == str(MEMBER.id):
            row["status"] = "suspended"
    assert run(reminder_service.deliver_due(db, URL)) == {"delivered": 0, "skipped": 1}


def test_a_long_queue_is_emptied_in_one_run() -> None:
    waiting = [50, 50, 7, 50]

    async def job() -> dict[str, int]:
        return {"sent": waiting.pop(0), "failed": 0}

    assert run(jobs._until_empty(job, 50, float("inf"))) == {"sent": 107, "failed": 0}
    assert waiting == [50]  # a batch that is not full means nothing was left


def test_a_run_stops_when_its_time_is_up() -> None:
    async def job() -> dict[str, int]:
        return {"sent": 50}

    assert run(jobs._until_empty(job, 50, 0)) == {"sent": 50}


def test_a_live_session_is_not_ended_when_livekit_cannot_answer(db) -> None:
    session = next(s for s in db.tables["sessions"] if s["id"] == SESSION_GRACE)
    started = (datetime.now(UTC) - timedelta(days=2)).isoformat()
    session.update(status="live", starts_at=started, ends_at=None)

    class Rooms:
        code = api.TwirpErrorCode.UNAVAILABLE

        async def list_participants(self, _request):
            raise api.TwirpError(self.code, "no answer", status=503)

    class LiveKit:
        room = Rooms()

    assert run(sessions.end_stale(db, LiveKit())) == {"ended": 0}
    assert session["status"] == "live"
    Rooms.code = api.TwirpErrorCode.NOT_FOUND
    assert run(sessions.end_stale(db, LiveKit())) == {"ended": 1}
