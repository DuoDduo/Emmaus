"""Church isolation and permissions, through the real routes, on an in-memory database.

Two churches, "grace" and "hope". Nobody in one may read or change the other's data,
whatever ids they send, and each role can do exactly what the matrix in
docs/product-spec.md says.
"""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user, get_db
from app.main import app
from app.schemas.common import AuthUser
from app.services.invitations import hash_token
from tests.fake_db import FakeDb

GRACE, HOPE = "a0000000-0000-0000-0000-000000000001", "b0000000-0000-0000-0000-000000000002"
SESSION_GRACE = "5a000000-0000-0000-0000-000000000001"
SESSION_HOPE = "5b000000-0000-0000-0000-000000000002"
GROUP_HOPE = "6b000000-0000-0000-0000-000000000002"
QUESTION_HOPE = "7b000000-0000-0000-0000-000000000002"


def person(n: int, name: str) -> AuthUser:
    return AuthUser(
        id=f"00000000-0000-0000-0000-00000000000{n}",
        display_name=name,
        email=f"{name.lower()}@example.com",
        aal="aal2",  # signed in with two-step, as staff must be
    )


OWNER, ADMIN, PASTOR, MEMBER, PENDING, OUTSIDER, HOPE_MEMBER = (
    person(1, "Olu"),
    person(2, "Ada"),
    person(3, "Ben"),
    person(4, "Cara"),
    person(5, "Dan"),
    person(6, "Eve"),
    person(7, "Femi"),
)


def church(org_id: str, slug: str, status: str = "active") -> dict:
    return {
        "id": org_id,
        "slug": slug,
        "name": slug.title(),
        "tagline": None,
        "description": None,
        "welcome_message": None,
        "logo_url": None,
        "brand_color": None,
        "timezone": "UTC",
        "country": None,
        "website_url": None,
        "contact_email": None,
        "status": status,
        "is_public": True,
        "allow_join_requests": True,
        "onboarding": {},
        "created_at": "2026-12-01T00:00:00Z",
    }


def membership(org_id: str, user: AuthUser, role: str, status: str = "active") -> dict:
    return {
        "org_id": org_id,
        "profile_id": str(user.id),
        "role": role,
        "status": status,
        "joined_at": "2026-12-01T00:00:00Z",
        "profiles": {"display_name": user.display_name, "email": user.email},
    }


def session_row(session_id: str, org_id: str, title: str) -> dict:
    starts = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    return {
        "id": session_id,
        "org_id": org_id,
        "group_id": None,
        "host_id": str(OWNER.id),
        "title": title,
        "description": None,
        "kind": "study",
        "status": "scheduled",
        "starts_at": starts,
        "ends_at": None,
        "passage": None,
        "waiting_room": True,
        "room_name": f"room_{session_id[:4]}",
    }


@pytest.fixture
def db() -> FakeDb:
    return FakeDb(
        {
            "organizations": [church(GRACE, "grace"), church(HOPE, "hope")],
            "organization_members": [
                membership(GRACE, OWNER, "owner"),
                membership(GRACE, ADMIN, "admin"),
                membership(GRACE, PASTOR, "pastor"),
                membership(GRACE, MEMBER, "member"),
                membership(GRACE, PENDING, "member", status="pending"),
                membership(HOPE, HOPE_MEMBER, "owner"),
            ],
            "profiles": [
                {"id": str(u.id), "display_name": u.display_name, "email": u.email}
                for u in (OWNER, ADMIN, PASTOR, MEMBER, PENDING, OUTSIDER, HOPE_MEMBER)
            ],
            "sessions": [
                session_row(SESSION_GRACE, GRACE, "Grace study"),
                session_row(SESSION_HOPE, HOPE, "Hope study"),
            ],
            "groups": [{"id": GROUP_HOPE, "org_id": HOPE, "name": "Hope youth"}],
            "plans": [
                {
                    "id": "free",
                    "name": "Free",
                    "is_public": True,
                    "limits": {"members": 50, "recording": True, "recording_retention_days": 7},
                },
                {
                    "id": "growth",
                    "name": "Growth",
                    "is_public": True,
                    "limits": {"members": 300, "recording": True, "storage_gb": 50},
                },
            ],
            "quiz_questions": [
                {
                    "id": QUESTION_HOPE,
                    "quiz_id": "q-hope",
                    "position": 0,
                    "prompt": "Where?",
                    "options": ["Emmaus", "Jericho"],
                    "correct_index": 0,
                    "time_limit_seconds": 20,
                    "opened_at": datetime.now(UTC).isoformat(),
                    "quizzes": {"org_id": HOPE, "status": "open"},
                }
            ],
        }
    )


@pytest.fixture
def as_user(db: FakeDb):
    """as_user(OWNER) returns a client that acts as that person."""
    app.dependency_overrides[get_db] = lambda: db

    def client_for(user: AuthUser) -> TestClient:
        app.dependency_overrides[get_current_user] = lambda: user
        return TestClient(app)

    yield client_for
    app.dependency_overrides.clear()


# --- Isolation ------------------------------------------------------------------


def test_members_see_only_their_own_church_sessions(as_user) -> None:
    response = as_user(MEMBER).get("/orgs/grace/sessions")
    assert response.status_code == 200
    assert [s["title"] for s in response.json()] == ["Grace study"]


def test_people_cannot_open_a_church_they_do_not_belong_to(as_user) -> None:
    response = as_user(MEMBER).get("/orgs/hope/sessions")
    assert response.status_code == 403
    assert response.json()["error"]["message"] == "You are not a member of this church"


def test_another_churchs_session_id_is_not_found_through_your_church(as_user) -> None:
    response = as_user(MEMBER).get(f"/orgs/grace/sessions/{SESSION_HOPE}")
    assert response.status_code == 404


def test_another_churchs_quiz_question_cannot_be_answered(as_user, db) -> None:
    response = as_user(MEMBER).post(
        f"/orgs/grace/quizzes/questions/{QUESTION_HOPE}/answers", json={"choiceIndex": 0}
    )
    assert response.status_code == 404
    assert not db.tables.get("quiz_answers")


def test_a_group_from_another_church_cannot_be_attached_to_a_session(as_user) -> None:
    body = {"title": "Youth night", "startsAt": "2027-01-10T18:00:00+00:00", "groupId": GROUP_HOPE}
    response = as_user(PASTOR).post("/orgs/grace/sessions", json=body)
    assert response.status_code == 404
    assert response.json()["error"]["message"] == "Group not found"


def test_pending_members_wait_for_approval(as_user) -> None:
    response = as_user(PENDING).get("/orgs/grace")
    assert response.status_code == 403
    assert "waiting for approval" in response.json()["error"]["message"]


def test_a_suspended_church_is_closed_to_its_members(as_user, db) -> None:
    db.tables["organizations"][0]["status"] = "suspended"
    response = as_user(MEMBER).get("/orgs/grace/sessions")
    assert response.status_code == 403


# --- Roles -----------------------------------------------------------------------


def test_members_cannot_schedule_sessions(as_user) -> None:
    body = {"title": "My own study", "startsAt": "2027-01-10T18:00:00+00:00"}
    response = as_user(MEMBER).post("/orgs/grace/sessions", json=body)
    assert response.status_code == 403


def test_email_addresses_are_for_pastors_and_above(as_user) -> None:
    as_member = as_user(MEMBER).get("/orgs/grace/members").json()
    assert all(m["email"] is None for m in as_member)
    as_pastor = as_user(PASTOR).get("/orgs/grace/members").json()
    assert {m["email"] for m in as_pastor} >= {"cara@example.com"}


def add_leader(db) -> AuthUser:
    leader = person(8, "Gina")
    db.tables["organization_members"].append(membership(GRACE, leader, "leader"))
    return leader


def test_join_requests_are_for_leaders_and_above(as_user, db) -> None:
    assert as_user(MEMBER).get("/orgs/grace/members?status=pending").status_code == 403
    for user in (add_leader(db), PASTOR, ADMIN):
        pending = as_user(user).get("/orgs/grace/members?status=pending").json()
        assert [m["displayName"] for m in pending] == ["Dan"]


def test_leaders_approve_join_requests_but_cannot_change_roles(as_user, db) -> None:
    leader = add_leader(db)
    assert as_user(leader).post(f"/orgs/grace/members/{PENDING.id}/approve").status_code == 204
    path = f"/orgs/grace/members/{MEMBER.id}"
    assert as_user(leader).patch(path, json={"role": "leader"}).status_code == 403


def test_pastors_manage_members_and_leaders_but_not_pastors(as_user, db, fakes) -> None:
    path = f"/orgs/grace/members/{MEMBER.id}"
    assert as_user(PASTOR).patch(path, json={"role": "pastor"}).status_code == 403
    assert as_user(PASTOR).patch(path, json={"role": "leader"}).status_code == 200
    assert as_user(PASTOR).delete(path).status_code == 204
    assert as_user(PASTOR).patch("/orgs/grace", json={"tagline": "Come home"}).status_code == 200
    assert as_user(PASTOR).put("/orgs/grace/message-settings", json={}).status_code == 200


def test_admins_cannot_make_admins_but_owners_can(as_user) -> None:
    path = f"/orgs/grace/members/{MEMBER.id}"
    assert as_user(ADMIN).patch(path, json={"role": "admin"}).status_code == 403
    assert as_user(ADMIN).patch(path, json={"role": "leader"}).status_code == 200
    assert as_user(OWNER).patch(path, json={"role": "admin"}).status_code == 200


def test_role_changes_are_audited(as_user, db) -> None:
    as_user(ADMIN).patch(f"/orgs/grace/members/{MEMBER.id}", json={"role": "leader"})
    entry = db.tables["audit_logs"][-1]
    assert entry["action"] == "member.role_changed"
    assert entry["metadata"] == {"from": "member", "to": "leader"}
    assert entry["org_id"] == GRACE


def test_approving_a_join_request_activates_the_member(as_user, db) -> None:
    response = as_user(ADMIN).post(f"/orgs/grace/members/{PENDING.id}/approve")
    assert response.status_code == 204
    assert as_user(PENDING).get("/orgs/grace").status_code == 200


def test_asking_to_join_creates_a_pending_request(as_user) -> None:
    response = as_user(OUTSIDER).post("/orgs/grace/join")
    assert response.json() == {"status": "pending"}
    assert as_user(OUTSIDER).get("/orgs/grace").status_code == 403


# --- Invitations -------------------------------------------------------------------


def invite(as_user, email: str = "eve@example.com", role: str = "leader") -> str:
    response = as_user(ADMIN).post("/orgs/grace/invitations", json={"email": email, "role": role})
    assert response.status_code == 201, response.text
    return response.json()["link"].rsplit("/", 1)[1]


def test_only_a_hash_of_the_invitation_token_is_stored(as_user, db) -> None:
    token = invite(as_user)
    stored = db.tables["invitations"][-1]
    assert stored["token_hash"] == hash_token(token)
    assert token not in str(stored)


def test_invitation_preview_masks_the_email(as_user) -> None:
    token = invite(as_user)
    preview = as_user(OUTSIDER).get(f"/invitations/{token}").json()
    assert preview["email"] == "e**@example.com"
    assert preview["church"]["slug"] == "grace"


def test_an_invitation_only_works_for_the_invited_email(as_user) -> None:
    token = invite(as_user)
    wrong = as_user(HOPE_MEMBER).post(f"/invitations/{token}/accept")
    assert wrong.status_code == 403

    right = as_user(OUTSIDER).post(f"/invitations/{token}/accept")
    assert right.json() == {"slug": "grace"}
    assert as_user(OUTSIDER).get("/orgs/grace").json()["myRole"] == "leader"

    again = as_user(OUTSIDER).post(f"/invitations/{token}/accept")
    assert again.status_code == 409


def test_admins_cannot_invite_admins(as_user) -> None:
    response = as_user(ADMIN).post(
        "/orgs/grace/invitations", json={"email": "x@example.com", "role": "admin"}
    )
    assert response.status_code == 403


# --- Registering a church -------------------------------------------------------------


APPLICATION = {
    "name": "Calvary Chapel",
    "slug": "calvary",
    "city": "Lagos",
    "applicantRole": "Senior pastor",
}


def test_registering_a_church_makes_you_its_owner(as_user, db) -> None:
    response = as_user(OUTSIDER).post("/orgs", json=APPLICATION)
    assert response.status_code == 201
    org_id = response.json()["id"]
    owner = [m for m in db.tables["organization_members"] if m["org_id"] == org_id]
    assert owner[0]["role"] == "owner"
    assert db.tables["subscriptions"][-1] == {
        **db.tables["subscriptions"][-1],
        "org_id": org_id,
        "plan_id": "free",
    }


def test_reserved_church_addresses_are_refused(as_user) -> None:
    response = as_user(OUTSIDER).post(
        "/orgs", json={**APPLICATION, "name": "Admin", "slug": "admin"}
    )
    assert response.status_code == 422


def test_the_invited_person_is_emailed_the_link(as_user, db) -> None:
    created = as_user(ADMIN).post(
        "/orgs/grace/invitations", json={"email": "New.Person@Example.com", "role": "member"}
    )
    assert created.status_code == 201
    body = created.json()
    assert body["emailed"] is True

    email = db.tables["email_outbox"][-1]
    assert email["to_email"] == "new.person@example.com"
    assert email["kind"] == "invitation"
    assert "invited" in email["subject"]
    assert body["link"] in email["html_body"] and body["link"] in email["text_body"]


def test_a_new_person_signs_up_with_the_invited_email_and_joins(as_user, db) -> None:
    token = invite(as_user)
    assert as_user(OUTSIDER).get("/orgs/grace").status_code == 403
    assert as_user(OUTSIDER).post(f"/invitations/{token}/accept").status_code == 200
    members = [m for m in db.tables["organization_members"] if m["profile_id"] == str(OUTSIDER.id)]
    assert members and members[0]["status"] == "active"
