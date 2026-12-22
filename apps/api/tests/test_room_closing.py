"""An empty room does not end a session before its planned end, so people can come back
after a dropped connection (and guests are not told it is over). Sessions left empty past
their end are ended by the background job."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from livekit import api

from app.api.routes import webhooks
from tests.test_guests import ask, grace_session, link
from tests.test_notifications import cron  # noqa: F401  (fixture)
from tests.test_tenancy import OUTSIDER, PASTOR, SESSION_GRACE

JOIN = f"/orgs/grace/sessions/{SESSION_GRACE}/join"


def room_finished(as_user, db, monkeypatch) -> None:
    event = api.WebhookEvent(
        event="room_finished",
        room=api.Room(name=grace_session(db)["room_name"]),
        created_at=int(datetime.now(UTC).timestamp()),
    )

    class Receiver:
        def receive(self, body: str, auth: str) -> api.WebhookEvent:
            return event

    monkeypatch.setattr(webhooks, "create_webhook_receiver", lambda settings: Receiver())
    assert as_user(PASTOR).post("/webhooks/livekit", content="{}").status_code == 200


def start_now(as_user, db, *, started_ago: timedelta = timedelta(0)) -> dict:
    session = grace_session(db)
    session["starts_at"] = (datetime.now(UTC) - started_ago).isoformat()
    assert as_user(PASTOR).post(JOIN).json()["status"] == "admitted"
    assert session["status"] == "live"
    return session


def test_an_empty_room_before_the_end_keeps_the_session_open(as_user, db, fakes, monkeypatch):
    token = link(as_user, db)
    session = start_now(as_user, db)
    room_finished(as_user, db, monkeypatch)
    assert session["status"] == "live"
    # People can still come in, guests included.
    assert as_user(PASTOR).post(JOIN).status_code == 200
    assert ask(as_user(OUTSIDER), token).status_code == 201


def test_an_empty_room_after_the_planned_end_ends_it(as_user, db, fakes, monkeypatch):
    session = start_now(as_user, db, started_ago=timedelta(hours=3))
    room_finished(as_user, db, monkeypatch)
    assert session["status"] == "ended"


def test_the_job_ends_live_sessions_left_empty_past_their_end(
    as_user,
    db,
    fakes,
    cron,  # noqa: F811 - the fixture imported above
):
    session = start_now(as_user, db, started_ago=timedelta(hours=3))
    fakes["livekit"].participants = [SimpleNamespace(identity="someone")]
    as_user(PASTOR).post("/jobs/sessions", headers=cron)
    assert session["status"] == "live"  # people are still talking

    fakes["livekit"].participants = []
    result = as_user(PASTOR).post("/jobs/sessions", headers=cron).json()
    assert result == {"ended": 1}
    assert session["status"] == "ended"


def test_the_job_leaves_sessions_that_are_still_within_their_time(
    as_user,
    db,
    fakes,
    cron,  # noqa: F811 - the fixture imported above
):
    session = start_now(as_user, db)
    as_user(PASTOR).post("/jobs/sessions", headers=cron)
    assert session["status"] == "live"
