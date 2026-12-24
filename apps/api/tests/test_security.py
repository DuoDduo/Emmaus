"""Doors that must stay shut: every route asks who is calling, a room pass stops working
once its holder should not be there, and an email address alone opens nothing."""

import re
from datetime import UTC, datetime
from pathlib import Path

import pytest
from livekit import api

from app.api import deps
from app.api.routes import webhooks
from app.main import app
from tests.test_guests import ROOM, ask, grace_session, guest_call, link
from tests.test_tenancy import GRACE, MEMBER, OUTSIDER, PASTOR, SESSION_GRACE

JOIN = f"/orgs/grace/sessions/{SESSION_GRACE}/join"
MIGRATIONS = Path(__file__).parents[3] / "supabase" / "migrations"

# Everything a stranger may call. Webhooks check a signature and jobs a secret instead.
OPEN_TO_ALL = ("/health", "/plans", "/public/", "/webhooks/", "/jobs/")
# Shown before signing in, so people know what they are invited to. They change nothing.
OPEN_PREVIEWS = {("GET", "/invitations/{token}"), ("GET", "/staff-invites/{token}")}


def closed_routes() -> list[tuple[str, str]]:
    return sorted(
        (method.upper(), path)
        for path, methods in app.openapi()["paths"].items()
        if not path.startswith(OPEN_TO_ALL)
        for method in methods
        if (method.upper(), path) not in OPEN_PREVIEWS
    )


def fill(path: str) -> str:
    path = path.replace("{org_slug}", "grace").replace("{token}", "t" * 32)
    return re.sub(r"\{[^}]+\}", SESSION_GRACE, path)


class RefusingAuth:
    async def get_user(self, token: str):
        raise ValueError("bad or expired token")


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer made-up-or-expired"}])
def test_every_route_needs_a_valid_sign_in(as_user, db, fakes, monkeypatch, headers) -> None:
    client = as_user(OUTSIDER)
    app.dependency_overrides.pop(deps.get_current_user)  # nobody is signed in after all
    db.auth = RefusingAuth()
    monkeypatch.setattr(app.state, "db", db, raising=False)
    routes = closed_routes()
    assert len(routes) > 100
    answers = {
        (method, path): client.request(method, fill(path), headers=headers).status_code
        for method, path in routes
    }
    assert {route: code for route, code in answers.items() if code != 401} == {}


# --- A room pass (LiveKit token) lasts two hours, whatever happens meanwhile --------------


def arrives(as_user, db, monkeypatch, identity: str) -> None:
    event = api.WebhookEvent(
        event="participant_joined",
        room=api.Room(name=grace_session(db)["room_name"]),
        participant=api.ParticipantInfo(identity=identity),
        created_at=int(datetime.now(UTC).timestamp()),
    )

    class Receiver:
        def receive(self, body: str, auth: str) -> api.WebhookEvent:
            return event

    monkeypatch.setattr(webhooks, "create_webhook_receiver", lambda settings: Receiver())
    assert as_user(PASTOR).post("/webhooks/livekit", content="{}").status_code == 200


def turned_away(fakes) -> list[str]:
    return [request.identity for name, request in fakes["livekit"].calls if name == "remove"]


def test_people_who_were_let_in_are_left_alone(as_user, db, fakes, monkeypatch) -> None:
    grace_session(db)["waiting_room"] = False
    for person in (PASTOR, MEMBER):
        assert as_user(person).post(JOIN).json()["status"] == "admitted"
        arrives(as_user, db, monkeypatch, str(person.id))
    arrives(as_user, db, monkeypatch, "EG_recorder")
    assert turned_away(fakes) == []


def test_a_removed_member_cannot_come_back_on_an_old_pass(as_user, db, fakes, monkeypatch) -> None:
    grace_session(db)["waiting_room"] = False
    as_user(MEMBER).post(JOIN)
    as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/remove")
    fakes["livekit"].calls.clear()
    arrives(as_user, db, monkeypatch, str(MEMBER.id))
    assert turned_away(fakes) == [str(MEMBER.id)]


def test_a_removed_guest_cannot_come_back_on_an_old_pass(as_user, db, fakes, monkeypatch) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    identity = f"guest_{ask(as_user(OUTSIDER), token).json()['guestId']}"
    arrives(as_user, db, monkeypatch, identity)
    assert turned_away(fakes) == []
    as_user(PASTOR).post(f"{ROOM}/participants/{identity}/remove")
    fakes["livekit"].calls.clear()
    arrives(as_user, db, monkeypatch, identity)
    assert turned_away(fakes) == [identity]


def test_nobody_reopens_a_session_that_has_ended(as_user, db, fakes, monkeypatch) -> None:
    grace_session(db)["waiting_room"] = False
    as_user(MEMBER).post(JOIN)
    grace_session(db)["status"] = "ended"
    db.tables["attendance"] = []
    arrives(as_user, db, monkeypatch, str(MEMBER.id))
    assert turned_away(fakes) == [str(MEMBER.id)]
    assert db.tables["attendance"] == []  # and they are not counted as having come


def test_leaving_the_church_means_leaving_its_live_room(as_user, db, fakes, monkeypatch) -> None:
    grace_session(db).update({"waiting_room": False, "status": "live"})
    as_user(MEMBER).post(JOIN)
    assert as_user(PASTOR).delete(f"/orgs/grace/members/{MEMBER.id}").status_code == 204
    assert turned_away(fakes) == [str(MEMBER.id)]
    fakes["livekit"].calls.clear()
    arrives(as_user, db, monkeypatch, str(MEMBER.id))
    assert turned_away(fakes) == [str(MEMBER.id)]


# --- Guests: an email address is not proof of who someone is ------------------------------


def admitted_guest(as_user, token: str) -> dict:
    guest = ask(as_user(OUTSIDER), token).json()
    let_in = as_user(PASTOR).post(f"{ROOM}/waiting/guest_{guest['guestId']}/admit")
    assert let_in.status_code < 300
    return guest


def test_a_guests_email_does_not_open_the_waiting_room(as_user, db, fakes) -> None:
    token = link(as_user, db)
    admitted_guest(as_user, token)
    client = as_user(OUTSIDER)
    stranger = ask(client, token).json()  # the same email, without the key
    assert stranger["status"] == "waiting"
    assert guest_call(client, token, stranger, "/join").json()["token"] is None


def test_a_guest_who_shows_their_key_goes_straight_back_in(as_user, db, fakes) -> None:
    token = link(as_user, db)
    guest = admitted_guest(as_user, token)
    email = db.tables["session_guests"][0]["email"]
    again = as_user(OUTSIDER).post(
        f"/public/session-links/{token}/guests",
        json={"name": "Tunde", "email": email},
        headers={"X-Guest-Key": guest["key"]},
    )
    assert again.json()["status"] == "admitted"
    assert again.json()["key"] != guest["key"]


# --- Smaller ones -------------------------------------------------------------------------


def test_an_old_invitation_does_not_undo_a_suspension(as_user, db) -> None:
    made = as_user(PASTOR).post(
        "/orgs/grace/invitations", json={"email": MEMBER.email, "role": "member"}
    )
    row = next(
        r
        for r in db.tables["organization_members"]
        if r["org_id"] == GRACE and r["profile_id"] == str(MEMBER.id)
    )
    row["status"] = "suspended"
    token = made.json()["link"].rsplit("/", 1)[-1]
    assert as_user(MEMBER).post(f"/invitations/{token}/accept").status_code == 403
    assert row["status"] == "suspended"


def test_what_was_typed_is_not_repeated_in_an_error(as_user) -> None:
    answer = as_user(PASTOR).post("/orgs/grace/sessions", json={"title": "private words " * 20})
    assert answer.status_code == 422
    assert "private words" not in answer.text
    assert set(answer.json()["error"]["issues"][0]) == {"type", "loc", "msg"}


def test_every_table_is_closed_to_the_browser() -> None:
    """The apps read nothing from Supabase directly. A new table needs row-level security,
    and nothing may be granted to people again without changing this test on purpose."""
    files = sorted(MIGRATIONS.glob("*.sql"))
    text = "\n".join(re.sub(r"--.*", "", f.read_text(encoding="utf-8")) for f in files).lower()
    made = set(re.findall(r"create table (?:if not exists )?(?:public\.)?(\w+)", text))
    guarded = set(re.findall(r"alter table (?:public\.)?(\w+)\s+enable row level security", text))
    assert len(made) > 25
    assert made - guarded == set()

    closing = "revoke all on all tables in schema public from anon, authenticated;"
    assert closing in text
    assert not re.search(r"grant [^;]+ to [^;]*(anon|authenticated)", text.split(closing)[-1])
