"""Notifications, preferences, announcements, the email outbox and the job endpoint."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.clients.email import EmailError, parse_brevo_response
from app.core.config import get_settings
from app.main import app
from app.services import email_outbox
from tests.test_tenancy import GRACE, HOPE, MEMBER, OWNER, PASTOR, PENDING, add_leader


def note(org_id: str, user, title: str, read: bool = False) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "org_id": org_id,
        "profile_id": str(user.id),
        "kind": "test",
        "title": title,
        "body": None,
        "link": None,
        "read_at": "2026-12-20T00:00:00+00:00" if read else None,
        "created_at": "2026-12-20T00:00:00+00:00",
    }


@pytest.fixture
def cron(fakes):
    settings = get_settings().model_copy(update={"cron_secret": "s3cret"})
    app.dependency_overrides[get_settings] = lambda: settings
    return {"Authorization": "Bearer s3cret"}


def test_people_see_only_their_own_notifications_in_this_church(as_user, db) -> None:
    db.tables["notifications"] = [
        note(GRACE, MEMBER, "mine"),
        note(HOPE, MEMBER, "other-church"),
        note(GRACE, PASTOR, "someone-else"),
    ]
    titles = [n["title"] for n in as_user(MEMBER).get("/orgs/grace/notifications").json()]
    assert titles == ["mine"]


def test_nobody_can_mark_someone_elses_notification(as_user, db) -> None:
    db.tables["notifications"] = [note(GRACE, PASTOR, "theirs")]
    theirs = db.tables["notifications"][0]["id"]
    response = as_user(MEMBER).post(f"/orgs/grace/notifications/{theirs}/read")
    assert response.status_code == 404
    assert db.tables["notifications"][0]["read_at"] is None


def test_unread_count_and_read_all(as_user, db) -> None:
    db.tables["notifications"] = [
        note(GRACE, MEMBER, "a"),
        note(GRACE, MEMBER, "b"),
        note(GRACE, MEMBER, "c", read=True),
    ]
    client = as_user(MEMBER)
    assert client.get("/orgs/grace/notifications/unread-count").json() == {"count": 2}
    assert client.post("/orgs/grace/notifications/read-all").status_code == 204
    assert client.get("/orgs/grace/notifications/unread-count").json() == {"count": 0}


def test_preferences_default_on_and_can_be_changed(as_user) -> None:
    client = as_user(MEMBER)
    assert client.get("/orgs/grace/notification-preferences").json() == {
        "emailReminders": True,
        "emailAnnouncements": True,
        "inApp": True,
    }
    client.patch("/orgs/grace/notification-preferences", json={"emailAnnouncements": False})
    prefs = client.get("/orgs/grace/notification-preferences").json()
    assert prefs["emailAnnouncements"] is False and prefs["emailReminders"] is True


def test_announcements_reach_active_members_and_respect_choices(as_user, db) -> None:
    as_user(MEMBER).patch(
        "/orgs/grace/notification-preferences", json={"emailAnnouncements": False}
    )
    response = as_user(PASTOR).post(
        "/orgs/grace/announcements", json={"title": "Prayer night", "body": "Friday at 7"}
    )
    assert response.status_code == 201
    assert response.json() == {"recipients": 4}  # owner, admin, pastor, member; not pending
    notified = {n["profile_id"] for n in db.tables["notifications"]}
    assert str(PENDING.id) not in notified and str(MEMBER.id) in notified
    emailed = {e["to_email"] for e in db.tables["email_outbox"]}
    assert "cara@example.com" not in emailed  # Cara turned announcement emails off
    assert "olu@example.com" in emailed
    assert all(e["org_id"] == GRACE for e in db.tables["email_outbox"])
    assert db.tables["audit_logs"][-1]["action"] == "announcement.sent"


def test_members_cannot_send_announcements(as_user) -> None:
    response = as_user(MEMBER).post(
        "/orgs/grace/announcements", json={"title": "Hello all", "body": "Hi"}
    )
    assert response.status_code == 403


def test_leaders_can_send_announcements(as_user, db) -> None:
    response = as_user(add_leader(db)).post(
        "/orgs/grace/announcements", json={"title": "Hello all", "body": "Hi"}
    )
    assert response.status_code == 201


def queue(db, key: str = "k1") -> None:
    asyncio.run(
        email_outbox.enqueue(
            db,
            to_email="olu@example.com",
            subject="Hi",
            html="<p>Hi</p>",
            text="Hi",
            kind="test",
            idempotency_key=key,
            org_id=GRACE,
            profile_id=str(OWNER.id),
        )
    )


def test_the_same_email_is_queued_once(db) -> None:
    queue(db)
    queue(db)
    assert len(db.tables["email_outbox"]) == 1


def test_due_emails_are_sent_and_recorded(db, fakes) -> None:
    queue(db)
    counts = asyncio.run(email_outbox.send_due(db, fakes["email"]))
    assert counts == {"sent": 1, "retrying": 0, "failed": 0}
    row = db.tables["email_outbox"][0]
    assert row["status"] == "sent" and row["provider_message_id"] == "<msg-1@fake>"
    # A second run sends nothing again.
    assert asyncio.run(email_outbox.send_due(db, fakes["email"]))["sent"] == 0
    assert len(fakes["email"].sent) == 1


def test_temporary_failures_are_retried_later(db, fakes) -> None:
    queue(db)
    fakes["email"].fail_with = EmailError("Brevo answered 429", retryable=True)
    now = datetime.now(UTC)
    assert asyncio.run(email_outbox.send_due(db, fakes["email"], now))["retrying"] == 1
    row = db.tables["email_outbox"][0]
    assert row["status"] == "queued" and row["attempts"] == 1
    assert row["next_attempt_at"] > (now + timedelta(seconds=30)).isoformat()
    assert "429" in row["last_error"]


def test_permanent_failures_stop(db, fakes) -> None:
    queue(db)
    fakes["email"].fail_with = EmailError("Brevo answered 400", retryable=False)
    assert asyncio.run(email_outbox.send_due(db, fakes["email"]))["failed"] == 1
    assert db.tables["email_outbox"][0]["status"] == "failed"


def test_emails_give_up_after_max_attempts(db, fakes) -> None:
    queue(db)
    db.tables["email_outbox"][0]["attempts"] = 4
    fakes["email"].fail_with = EmailError("timeout", retryable=True)
    assert asyncio.run(email_outbox.send_due(db, fakes["email"]))["failed"] == 1


def test_brevo_answers_are_classified() -> None:
    with pytest.raises(EmailError) as busy:
        parse_brevo_response(429, "Too many requests")
    assert busy.value.retryable
    with pytest.raises(EmailError) as bad:
        parse_brevo_response(400, '{"code":"invalid_parameter"}')
    assert not bad.value.retryable


def test_jobs_need_the_cron_secret(as_user, db, cron) -> None:
    client = as_user(MEMBER)
    assert client.get("/jobs/emails").status_code == 401
    assert client.get("/jobs/emails", headers={"Authorization": "Bearer nope"}).status_code == 401
    queue(db)
    response = client.get("/jobs/emails", headers=cron)
    assert response.status_code == 200
    assert response.json()["sent"] == 1


def test_jobs_refuse_when_no_secret_is_set(as_user, fakes) -> None:
    settings = get_settings().model_copy(update={"cron_secret": ""})
    app.dependency_overrides[get_settings] = lambda: settings
    response = as_user(MEMBER).post("/jobs/emails", headers={"Authorization": "Bearer "})
    assert response.status_code == 503
