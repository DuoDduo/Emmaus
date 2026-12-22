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
