"""A session that has started shows as live with who started it, the church is told
once, and a second leader opening it joins the same room instead of starting it again."""

from datetime import UTC, datetime

from livekit import api

from app.api.routes import webhooks
from tests.test_tenancy import ADMIN, GRACE, MEMBER, OWNER, PASTOR, SESSION_GRACE

JOIN = f"/orgs/grace/sessions/{SESSION_GRACE}/join"
SESSION = f"/orgs/grace/sessions/{SESSION_GRACE}"


def live_notices(db) -> list[dict]:
    return [n for n in db.tables.get("notifications", []) if n["kind"] == "session.live"]


def test_the_first_leader_starts_it_and_everyone_else_is_told(as_user, db, fakes) -> None:
    assert as_user(PASTOR).post(JOIN).json()["status"] == "admitted"
    session = as_user(MEMBER).get(SESSION).json()
    assert session["status"] == "live"
    assert session["startedByName"] == "Ben"
    assert session["startedAt"]

    told = {n["profile_id"] for n in live_notices(db)}
    assert str(PASTOR.id) not in told  # the person who started it
    assert {str(MEMBER.id), str(OWNER.id), str(ADMIN.id)} <= told
    notice = live_notices(db)[0]
    assert notice["title"] == "Grace study is live now"
    assert notice["body"] == "Ben started it. Join now."
    assert notice["link"] == f"/c/grace/sessions/{SESSION_GRACE}"


def test_a_second_leader_joins_the_same_session_without_restarting_it(as_user, db, fakes) -> None:
    as_user(PASTOR).post(JOIN)
    sent = len(live_notices(db))
    assert as_user(ADMIN).post(JOIN).json()["status"] == "admitted"
    session = as_user(MEMBER).get(SESSION).json()
    assert session["startedByName"] == "Ben"  # still the first leader
    assert len(live_notices(db)) == sent  # nobody is told twice


def test_group_sessions_only_tell_the_group(as_user, db, fakes) -> None:
    db.tables["groups"].append({"id": "g-grace", "org_id": GRACE, "name": "Choir"})
    db.tables.setdefault("group_members", []).append(
        {"group_id": "g-grace", "profile_id": str(MEMBER.id), "org_id": GRACE}
    )
    db.tables["sessions"][0]["group_id"] = "g-grace"
    as_user(PASTOR).post(JOIN)
    assert {n["profile_id"] for n in live_notices(db)} == {str(MEMBER.id)}


def test_the_church_is_told_when_the_room_opens_before_any_leader(
    as_user, db, fakes, monkeypatch
) -> None:
    event = api.WebhookEvent(
        event="room_started",
        room=api.Room(name=db.tables["sessions"][0]["room_name"]),
        created_at=int(datetime.now(UTC).timestamp()),
    )

    class Receiver:
        def receive(self, body: str, auth: str) -> api.WebhookEvent:
            return event

    monkeypatch.setattr(webhooks, "create_webhook_receiver", lambda settings: Receiver())
    assert as_user(MEMBER).post("/webhooks/livekit", content="{}").status_code == 200
    assert db.tables["sessions"][0]["status"] == "live"
    assert live_notices(db)[0]["body"] == "It has started. Join now."
    # The room reporting again (or a leader joining now) sends nothing more.
    sent = len(live_notices(db))
    as_user(MEMBER).post("/webhooks/livekit", content="{}")
    as_user(PASTOR).post(JOIN)
    assert len(live_notices(db)) == sent
