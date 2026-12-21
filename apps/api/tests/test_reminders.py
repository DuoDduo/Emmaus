"""Reminder delivery: scheduled on create, moved with the session, cancelled with it,
sent once by the job, in the church's time zone, as each member's choices allow."""

import asyncio
from datetime import UTC, datetime, timedelta

from app.services import reminders
from tests.test_notifications import cron  # noqa: F401  (fixture)
from tests.test_tenancy import MEMBER, PASTOR, SESSION_GRACE, SESSION_HOPE

URL = "http://localhost:3000"


def remind(as_user, minutes: int = 60) -> dict:
    body = {"sessionId": SESSION_GRACE, "minutesBefore": minutes}
    response = as_user(MEMBER).post("/orgs/grace/reminders", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def make_due(db) -> None:
    past = (datetime.now(UTC) - timedelta(minutes=1)).isoformat()
    for row in db.tables["reminders"]:
        row["remind_at"] = past


def test_church_time_uses_the_church_time_zone() -> None:
    org = {"timezone": "Africa/Lagos"}
    assert (
        reminders.church_time("2026-12-22T18:00:00+00:00", org)
        == "Tuesday 22 December, 7:00 PM (Africa/Lagos)"
    )
    assert "(UTC)" in reminders.church_time("2026-12-22T18:00:00+00:00", {"timezone": "Nope/X"})


def test_a_reminder_remembers_its_offset(as_user, db) -> None:
    db.tables["sessions"][0]["starts_at"] = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    remind(as_user, 1440)
    assert db.tables["reminders"][0]["minutes_before"] == 1440


def test_moving_a_session_moves_its_reminders(as_user, db) -> None:
    remind(as_user, 60)
    new_start = datetime.now(UTC).replace(microsecond=0) + timedelta(days=3)
    response = as_user(PASTOR).patch(
        f"/orgs/grace/sessions/{SESSION_GRACE}", json={"startsAt": new_start.isoformat()}
    )
    assert response.status_code == 200, response.text
    remind_at = datetime.fromisoformat(db.tables["reminders"][0]["remind_at"])
    assert remind_at == new_start - timedelta(minutes=60)


def test_members_cannot_edit_sessions_and_other_churches_are_hidden(as_user) -> None:
    body = {"title": "Changed title"}
    path = f"/orgs/grace/sessions/{SESSION_GRACE}"
    assert as_user(MEMBER).patch(path, json=body).status_code == 403
    response = as_user(PASTOR).patch(f"/orgs/grace/sessions/{SESSION_HOPE}", json=body)
    assert response.status_code == 404


def test_cancelling_a_session_cancels_reminders_and_tells_members(as_user, db) -> None:
    remind(as_user)
    assert as_user(PASTOR).post(f"/orgs/grace/sessions/{SESSION_GRACE}/cancel").status_code == 204
    assert db.tables["reminders"][0]["cancelled_at"] is not None
    assert as_user(MEMBER).get("/orgs/grace/reminders").json() == []
    titles = [n["title"] for n in db.tables["notifications"]]
    assert titles == ["Cancelled: Grace study"]
    assert db.tables["email_outbox"][0]["to_email"] == "cara@example.com"
    # The job will not deliver a cancelled reminder.
    make_due(db)
    assert asyncio.run(reminders.deliver_due(db, URL))["delivered"] == 0


def test_due_reminders_are_delivered_once_in_the_church_time_zone(as_user, db) -> None:
    db.tables["organizations"][0]["timezone"] = "Africa/Lagos"
    remind(as_user)
    make_due(db)
    assert asyncio.run(reminders.deliver_due(db, URL)) == {"delivered": 1, "skipped": 0}
    assert asyncio.run(reminders.deliver_due(db, URL)) == {"delivered": 0, "skipped": 0}
    note = db.tables["notifications"][0]
    assert note["title"] == "Reminder: Grace study"
    assert note["link"] == f"/c/grace/sessions/{SESSION_GRACE}"
    assert "(Africa/Lagos)" in note["body"]
    email = db.tables["email_outbox"][0]
    assert email["to_email"] == "cara@example.com" and email["kind"] == "session.reminder"
    assert f"{URL}/c/grace/sessions/{SESSION_GRACE}" in email["text_body"]


def test_reminder_emails_respect_the_members_choice(as_user, db) -> None:
    as_user(MEMBER).patch("/orgs/grace/notification-preferences", json={"emailReminders": False})
    remind(as_user)
    make_due(db)
    asyncio.run(reminders.deliver_due(db, URL))
    assert len(db.tables["notifications"]) == 1
    assert not db.tables.get("email_outbox")


def test_reminders_for_a_session_that_ended_are_skipped(as_user, db) -> None:
    remind(as_user)
    make_due(db)
    db.tables["sessions"][0]["status"] = "ended"
    assert asyncio.run(reminders.deliver_due(db, URL)) == {"delivered": 0, "skipped": 1}


def test_the_tick_job_sends_reminders_and_their_emails(
    as_user,
    db,
    cron,  # noqa: F811 - the fixture imported above
    fakes,
) -> None:
    remind(as_user)
    make_due(db)
    response = as_user(MEMBER).post("/jobs/tick", headers=cron)
    assert response.status_code == 200
    assert response.json()["reminders"]["delivered"] == 1
    assert response.json()["emails"]["sent"] == 1
    assert fakes["email"].sent[0].subject.startswith("Reminder: Grace study")
