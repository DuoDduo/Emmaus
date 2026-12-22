"""The staff console: roles, teams, the support inbox, in-app support and the error log."""

import pytest

from app.main import app
from app.services import app_errors, support
from tests.test_tenancy import ADMIN, GRACE, HOPE_MEMBER, MEMBER, OUTSIDER, OWNER, PASTOR

BOSS, AGENT, WATCHER = OUTSIDER, ADMIN, PASTOR  # staff need not belong to a church


@pytest.fixture
def staffed(db):
    db.tables["platform_admins"] = [
        {"profile_id": str(BOSS.id), "role": "owner"},
        {"profile_id": str(AGENT.id), "role": "agent"},
        {"profile_id": str(WATCHER.id), "role": "viewer"},
    ]
    db.tables["staff_teams"] = [
        {"id": "7e000000-0000-0000-0000-000000000001", "name": "Support"},
        {"id": "7e000000-0000-0000-0000-000000000002", "name": "Engineering"},
    ]
    db.tables["staff_team_members"] = [
        {"team_id": "7e000000-0000-0000-0000-000000000001", "profile_id": str(AGENT.id)}
    ]
    return db


SUPPORT_TEAM = "7e000000-0000-0000-0000-000000000001"


def ask(client, subject="Cannot hear the leader", **extra):
    body = {"subject": subject, "category": "problem", "body": "No sound in the room.", **extra}
    return client.post("/support/tickets", json=body)


def outbox(db, kind):
    return [row for row in db.tables.get("email_outbox", []) if row["kind"] == kind]


# --- Roles -------------------------------------------------------------------------------


def test_only_staff_open_the_console_and_each_role_sees_its_place(as_user, staffed) -> None:
    assert as_user(MEMBER).get("/platform/overview").status_code == 403
    me = as_user(AGENT).get("/platform/me").json()
    assert me["role"] == "agent" and [t["name"] for t in me["teams"]] == ["Support"]
    assert as_user(WATCHER).get("/platform/support").status_code == 200
    staff = as_user(WATCHER).get("/platform/staff").json()
    assert [s["role"] for s in staff] == ["owner", "agent", "viewer"]


def test_only_owners_manage_staff_and_one_owner_always_stays(as_user, staffed) -> None:
    new = {"email": MEMBER.email, "role": "agent", "teamIds": [SUPPORT_TEAM]}
    assert as_user(AGENT).post("/platform/staff", json=new).status_code == 403
    added = as_user(BOSS).post("/platform/staff", json=new)
    assert added.status_code == 201
    assert added.json()["teams"][0]["name"] == "Support"
    unknown = {"email": "nobody@example.com", "role": "agent"}
    assert as_user(BOSS).post("/platform/staff", json=unknown).status_code == 404
    assert as_user(BOSS).post("/platform/staff", json=new).status_code == 409

    demote = as_user(BOSS).patch(f"/platform/staff/{BOSS.id}", json={"role": "admin"})
    assert demote.status_code == 409
    assert as_user(BOSS).delete(f"/platform/staff/{BOSS.id}").status_code == 409
    promote = as_user(BOSS).patch(f"/platform/staff/{MEMBER.id}", json={"role": "owner"})
    assert promote.json()["role"] == "owner"
    assert as_user(BOSS).delete(f"/platform/staff/{BOSS.id}").status_code == 204


def test_older_staff_tools_follow_the_roles(as_user, staffed) -> None:
    body = {"status": "suspended", "reason": "Payment dispute"}
    assert as_user(AGENT).patch(f"/platform/churches/{GRACE}", json=body).status_code == 403
    assert as_user(WATCHER).get("/platform/churches").status_code == 200


def test_admins_run_teams(as_user, staffed) -> None:
    assert as_user(AGENT).post("/platform/teams", json={"name": "Billing"}).status_code == 403
    staffed.tables["platform_admins"][1]["role"] = "admin"
    team = as_user(AGENT).post("/platform/teams", json={"name": "Billing"}).json()
    assert team["name"] == "Billing"
    names = [t["name"] for t in as_user(AGENT).get("/platform/teams").json()]
    assert names == ["Billing", "Engineering", "Support"]
    assert as_user(AGENT).delete(f"/platform/teams/{team['id']}").status_code == 204


# --- Support -----------------------------------------------------------------------------


def test_a_member_asks_and_an_agent_answers(as_user, staffed) -> None:
    opened = ask(as_user(MEMBER), orgSlug="grace", page="/c/grace/schedule")
    assert opened.status_code == 201
    ticket = opened.json()
    assert ticket["number"] >= 1001 and ticket["churchName"] == "Grace"

    inbox = as_user(AGENT).get("/platform/support?view=unassigned").json()
    assert [t["id"] for t in inbox] == [ticket["id"]]
    assert inbox[0]["waitingOnStaff"] is True

    path = f"/platform/support/{ticket['id']}"
    assert as_user(WATCHER).post(f"{path}/messages", json={"body": "Hi"}).status_code == 403
    note = {"body": "Probably their headset", "internal": True}
    assert as_user(AGENT).post(f"{path}/messages", json=note).status_code == 201
    answered = as_user(AGENT).post(f"{path}/messages", json={"body": "Try the speaker icon."})
    staff_view = answered.json()
    assert staff_view["status"] == "pending" and staff_view["assigneeName"] == AGENT.display_name
    assert len(staff_view["messages"]) == 3
    assert outbox(staffed, "support.answer")[0]["to_email"] == MEMBER.email

    mine = as_user(MEMBER).get("/support/tickets").json()
    assert mine[0]["unread"] is True
    seen = as_user(MEMBER).get(f"/support/tickets/{ticket['id']}").json()
    assert [m["fromStaff"] for m in seen["messages"]] == [False, True]  # no internal note
    assert as_user(MEMBER).get("/support/tickets").json()[0]["unread"] is False

    again = as_user(MEMBER).post(f"/support/tickets/{ticket['id']}/messages", json={"body": "No"})
    assert again.json()["status"] == "open"
    assert outbox(staffed, "support.reply")[0]["to_email"] == AGENT.email


def test_requests_stay_private_and_are_limited(as_user, staffed) -> None:
    ticket = ask(as_user(MEMBER)).json()
    assert as_user(OWNER).get(f"/support/tickets/{ticket['id']}").status_code == 404
    # A church they don't belong to isn't linked.
    other = ask(as_user(HOPE_MEMBER), orgSlug="grace").json()
    assert other["churchName"] is None
    for _ in range(support.TICKETS_PER_HOUR - 1):
        assert ask(as_user(MEMBER)).status_code == 201
    assert ask(as_user(MEMBER)).status_code == 429


def test_agents_take_requests_and_admins_hand_them_out(as_user, staffed) -> None:
    ticket = ask(as_user(MEMBER)).json()
    path = f"/platform/support/{ticket['id']}"
    to_boss = {"assigneeId": str(BOSS.id)}
    assert as_user(AGENT).patch(path, json=to_boss).status_code == 403
    taken = as_user(AGENT).patch(path, json={"assigneeId": str(AGENT.id), "teamId": SUPPORT_TEAM})
    assert taken.json()["teamName"] == "Support"
    assert as_user(BOSS).patch(path, json=to_boss).json()["assigneeName"] == BOSS.display_name
    urgent = as_user(AGENT).patch(path, json={"priority": "urgent", "status": "resolved"}).json()
    assert urgent["priority"] == "urgent" and urgent["status"] == "resolved"
    assert as_user(AGENT).get("/platform/support").json() == []
    assert len(as_user(AGENT).get("/platform/support?status=everything").json()) == 1
    assert as_user(AGENT).get("/platform/support?view=teams&status=everything").json()


# --- Errors ------------------------------------------------------------------------------


def test_unexpected_errors_are_grouped_and_staff_are_told_once(
    as_user, staffed, monkeypatch
) -> None:
    async def broken(*args, **kwargs):
        raise RuntimeError("database fell over at row 41")

    monkeypatch.setattr(support, "my_tickets", broken)
    app.state.db = staffed
    try:
        for _ in range(2):
            with pytest.raises(RuntimeError):
                as_user(MEMBER).get("/support/tickets")
    finally:
        del app.state.db
    [error] = staffed.tables["app_errors"]
    assert error["kind"] == "RuntimeError" and error["occurrences"] == 2
    assert error["location"] == "GET /support/tickets"
    alerts = outbox(staffed, "error.alert")
    assert {a["to_email"] for a in alerts} == {BOSS.email}  # owners, admins, Engineering

    listed = as_user(WATCHER).get("/platform/errors").json()
    assert listed[0]["occurrences"] == 2
    fixed = as_user(AGENT).patch(f"/platform/errors/{error['id']}", json={"status": "resolved"})
    assert fixed.json()["status"] == "resolved"
    assert as_user(WATCHER).patch(f"/platform/errors/{error['id']}", json={}).status_code == 403


def test_browser_errors_come_in_and_a_fixed_error_that_returns_is_new_again(
    as_user, staffed, monkeypatch
) -> None:
    body = {"kind": "TypeError", "message": "x is undefined", "location": "/c/grace/room/1"}
    assert as_user(MEMBER).post("/public/errors", json=body).status_code == 202
    assert as_user(MEMBER).post("/public/errors", json=body).status_code == 202
    [error] = staffed.tables["app_errors"]
    assert error["source"] == "web" and error["occurrences"] == 2
    error["status"] = "resolved"
    as_user(MEMBER).post("/public/errors", json=body)
    assert error["status"] == "new"

    monkeypatch.setattr(app_errors, "NEW_WEB_ERRORS_PER_HOUR", 1)
    other = {**body, "message": "something else entirely"}
    as_user(MEMBER).post("/public/errors", json=other)
    assert len(staffed.tables["app_errors"]) == 1


def test_numbers_and_ids_do_not_split_an_error() -> None:
    a = app_errors.fingerprint("api", "KeyError", "GET /x", "session 41 missing")
    b = app_errors.fingerprint("api", "KeyError", "GET /x", "session 42 missing")
    assert a == b


# --- Overview and detail pages --------------------------------------------------------------


def test_overview_and_detail_pages(as_user, staffed) -> None:
    ask(as_user(MEMBER), orgSlug="grace")
    overview = as_user(AGENT).get("/platform/overview").json()
    assert overview["churchesActive"] == 2
    assert overview["ticketsOpen"] == 1 and overview["ticketsUnassigned"] == 1
    assert overview["jobsStale"] is True  # no job has run in this test

    church = as_user(WATCHER).get(f"/platform/churches/{GRACE}/detail").json()
    assert church["leaders"][0]["role"] == "owner" and len(church["tickets"]) == 1
    person = as_user(WATCHER).get(f"/platform/users/{AGENT.id}/detail").json()
    assert person["staffRole"] == "agent"
    assert [c["role"] for c in person["churches"]] == ["admin"]


# --- Two-step sign-in ---------------------------------------------------------------------


def test_staff_need_two_step_sign_in_but_can_still_see_who_they_are(as_user, staffed) -> None:
    half_signed_in = BOSS.model_copy(update={"aal": "aal1"})
    client = as_user(half_signed_in)
    refused = client.get("/platform/overview")
    assert refused.status_code == 403
    assert refused.json()["error"]["code"] == "two_step_required"
    assert client.get("/platform/users").status_code == 403  # the older tools too
    me = client.get("/platform/me").json()
    assert me["role"] == "owner" and me["twoStepDone"] is False
    assert as_user(BOSS).get("/platform/me").json()["twoStepDone"] is True


def test_owners_see_and_reset_two_step_sign_in(as_user, staffed) -> None:
    staffed.auth.admin.mfa.give(str(AGENT.id))
    staffed.auth.admin.mfa.give(str(WATCHER.id), status="unverified")
    staff = {s["profileId"]: s for s in as_user(BOSS).get("/platform/staff").json()}
    assert staff[str(AGENT.id)]["twoStepOn"] is True
    assert staff[str(WATCHER.id)]["twoStepOn"] is False

    path = f"/platform/staff/{AGENT.id}/reset-two-step"
    assert as_user(AGENT).post(path).status_code == 403
    assert as_user(BOSS).post(path).status_code == 204
    assert staffed.auth.admin.mfa.factors[str(AGENT.id)] == []
    own = as_user(BOSS).post(f"/platform/staff/{BOSS.id}/reset-two-step")
    assert own.status_code == 409


# --- Invitations --------------------------------------------------------------------------


def invite_link(db) -> str:
    """The token in the newest staff invitation email."""
    text = outbox(db, "staff_invite")[-1]["text_body"]
    return text.split("/invite/staff/")[1].split()[0]


def test_an_owner_invites_a_new_hire_who_joins_with_their_role_and_teams(as_user, staffed) -> None:
    new = {"email": "Grace@Example.com", "role": "agent", "teamIds": [SUPPORT_TEAM]}
    assert as_user(AGENT).post("/platform/staff/invites", json=new).status_code == 403
    created = as_user(BOSS).post("/platform/staff/invites", json=new)
    assert created.status_code == 201
    body = created.json()
    assert body["email"] == "grace@example.com" and body["state"] == "open"
    assert body["teams"][0]["name"] == "Support" and "/invite/staff/" in body["link"]
    token = invite_link(staffed)
    assert token in body["link"]
    assert [i["email"] for i in as_user(WATCHER).get("/platform/staff/invites").json()] == [
        "grace@example.com"
    ]

    preview = as_user(MEMBER).get(f"/staff-invites/{token}").json()
    assert preview["role"] == "agent" and preview["email"].startswith("g*")

    wrong = as_user(MEMBER).post(f"/staff-invites/{token}/accept")
    assert wrong.status_code == 403  # Cara's email is not the invited one

    grace = MEMBER.model_copy(update={"email": "grace@example.com", "aal": "aal1"})
    assert as_user(grace).post(f"/staff-invites/{token}/accept").status_code == 204
    me = as_user(grace).get("/platform/me").json()
    assert me["role"] == "agent" and me["teams"][0]["name"] == "Support"
    assert me["twoStepDone"] is False
    assert as_user(grace).post(f"/staff-invites/{token}/accept").status_code == 409
    assert as_user(WATCHER).get("/platform/staff/invites").json() == []


def test_inviting_again_replaces_the_link_and_owners_can_withdraw(as_user, staffed) -> None:
    new = {"email": "joy@example.com", "role": "viewer"}
    first = as_user(BOSS).post("/platform/staff/invites", json=new).json()
    old_token = invite_link(staffed)
    second = as_user(BOSS).post("/platform/staff/invites", json=new).json()
    assert as_user(MEMBER).get(f"/staff-invites/{old_token}").json()["state"] == "revoked"
    assert first["id"] != second["id"]

    assert as_user(BOSS).delete(f"/platform/staff/invites/{second['id']}").status_code == 204
    assert as_user(WATCHER).get("/platform/staff/invites").json() == []

    already = {"email": AGENT.email, "role": "agent"}
    assert as_user(BOSS).post("/platform/staff/invites", json=already).status_code == 409
    assert as_user(MEMBER).get("/staff-invites/not-a-real-link-at-all-0000").status_code == 404


def test_the_two_step_level_is_read_from_the_sign_in_token() -> None:
    import base64
    import json

    from app.api.deps import assurance_level

    def token(claims: dict) -> str:
        body = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
        return f"header.{body}.signature"

    assert assurance_level(token({"aal": "aal2"})) == "aal2"
    assert assurance_level(token({"aal": "aal1"})) == "aal1"
    assert assurance_level(token({"aal": "aal9"})) == "aal1"
    assert assurance_level("not-a-token") == "aal1"
