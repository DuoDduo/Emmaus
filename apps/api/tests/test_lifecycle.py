"""Handing a church on, closing it, and account deletion: confirmations, who may do it,
and that nothing reaches across churches."""

import pytest

from tests.test_tenancy import (
    ADMIN,
    GRACE,
    HOPE_MEMBER,
    MEMBER,
    OUTSIDER,
    OWNER,
    PENDING,
    SESSION_GRACE,
)

STAFF = OUTSIDER


@pytest.fixture
def staff(db):
    db.tables["platform_admins"] = [{"profile_id": str(STAFF.id)}]


def role_of(db, user) -> str:
    rows = db.tables["organization_members"]
    return next(
        r["role"] for r in rows if r["org_id"] == GRACE and r["profile_id"] == str(user.id)
    )


# --- Ownership ------------------------------------------------------------------------------


def test_the_owner_hands_the_church_on_and_stays_as_admin(as_user, db) -> None:
    body = {"profileId": str(ADMIN.id), "confirmName": "grace"}
    response = as_user(OWNER).post("/orgs/grace/transfer-ownership", json=body)
    assert response.status_code == 204
    assert role_of(db, ADMIN) == "owner" and role_of(db, OWNER) == "admin"
    assert db.tables["audit_logs"][-1]["action"] == "church.ownership_transferred"


def test_transfer_needs_the_churchs_name(as_user, db) -> None:
    body = {"profileId": str(ADMIN.id), "confirmName": "Hope"}
    assert as_user(OWNER).post("/orgs/grace/transfer-ownership", json=body).status_code == 422
    assert role_of(db, OWNER) == "owner"


def test_only_the_owner_can_hand_the_church_on(as_user) -> None:
    body = {"profileId": str(ADMIN.id), "confirmName": "Grace"}
    assert as_user(ADMIN).post("/orgs/grace/transfer-ownership", json=body).status_code == 403


@pytest.mark.parametrize("target", [PENDING, HOPE_MEMBER, OUTSIDER])
def test_only_an_active_member_of_this_church_can_become_owner(as_user, db, target) -> None:
    body = {"profileId": str(target.id), "confirmName": "Grace"}
    assert as_user(OWNER).post("/orgs/grace/transfer-ownership", json=body).status_code == 404
    assert role_of(db, OWNER) == "owner"


# --- Closing --------------------------------------------------------------------------------


def test_closing_shuts_members_out_and_stops_reminders(as_user, db) -> None:
    db.tables["reminders"] = [
        {"id": "r1", "org_id": GRACE, "sent_at": None, "cancelled_at": None},
    ]
    wrong = as_user(OWNER).post("/orgs/grace/close", json={"confirmName": "Grac"})
    assert wrong.status_code == 422
    by_admin = as_user(ADMIN).post("/orgs/grace/close", json={"confirmName": "Grace"})
    assert by_admin.status_code == 403

    closed = as_user(OWNER).post("/orgs/grace/close", json={"confirmName": "Grace"})
    assert closed.status_code == 204
    assert db.tables["organizations"][0]["status"] == "deactivated"
    assert db.tables["reminders"][0]["cancelled_at"] is not None
    assert as_user(MEMBER).get("/orgs/grace/sessions").status_code == 403
    assert db.tables["organizations"][1]["status"] == "active"


# --- Account deletion -----------------------------------------------------------------------


def test_owners_must_hand_on_their_church_before_asking_for_deletion(as_user, db) -> None:
    churches = {o["id"]: o for o in db.tables["organizations"]}
    for row in db.tables["organization_members"]:
        row["organizations"] = churches[row["org_id"]]
    response = as_user(OWNER).post("/me/deletion-request", json={})
    assert response.status_code == 409 and "Grace" in response.json()["error"]["message"]


def test_members_ask_for_deletion_and_can_take_it_back(as_user) -> None:
    asked = as_user(MEMBER).post("/me/deletion-request", json={"reason": "Moving away"})
    assert asked.status_code == 200 and asked.json()["requestedAt"] is not None
    assert as_user(MEMBER).get("/me/deletion-request").json()["reason"] == "Moving away"
    assert as_user(MEMBER).delete("/me/deletion-request").json()["requestedAt"] is None


def test_staff_delete_only_accounts_that_asked(as_user, db, staff) -> None:
    db.tables["sessions"][0]["host_id"] = str(MEMBER.id)
    path = f"/platform/users/{MEMBER.id}"
    assert as_user(STAFF).delete(path).status_code == 409

    as_user(MEMBER).post("/me/deletion-request", json={})
    assert as_user(ADMIN).delete(path).status_code == 403
    assert as_user(STAFF).delete(path).status_code == 204
    assert db.auth.admin.deleted == [str(MEMBER.id)]
    assert str(MEMBER.id) not in [p["id"] for p in db.tables["profiles"]]
    grace_session = next(s for s in db.tables["sessions"] if s["id"] == SESSION_GRACE)
    assert grace_session["host_id"] == str(OWNER.id)
    assert db.tables["audit_logs"][-1]["action"] == "platform.account_deleted"
    listed = as_user(STAFF).get("/platform/users").json()
    assert str(MEMBER.id) not in [u["id"] for u in listed]
