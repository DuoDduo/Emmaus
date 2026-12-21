"""Finding a church by name, marking sessions complete or deleting them, and session
share links that bring newcomers into the church and onto the session."""

from app.services.organizations import search_pattern
from tests.test_tenancy import (
    GRACE,
    MEMBER,
    OUTSIDER,
    PASTOR,
    PENDING,
    SESSION_GRACE,
    SESSION_HOPE,
)

BASE = "/orgs/grace/sessions"


def grace_session(db) -> dict:
    return next(r for r in db.tables["sessions"] if r["id"] == SESSION_GRACE)


def membership_of(db, user) -> dict | None:
    return next(
        (
            r
            for r in db.tables["organization_members"]
            if r["org_id"] == GRACE and r["profile_id"] == str(user.id)
        ),
        None,
    )


# Finding a church


def test_search_pattern_ignores_wildcards_and_short_queries() -> None:
    assert search_pattern("grace  chapel") == "%grace%chapel%"
    assert search_pattern("%_") is None
    assert search_pattern("g") is None


def test_churches_are_found_by_name_without_signing_in(as_user, db) -> None:
    found = as_user(OUTSIDER).get("/public/orgs", params={"q": "gra"})
    assert found.status_code == 200
    assert [church["slug"] for church in found.json()] == ["grace"]
    assert "city" in found.json()[0]


def test_private_and_closed_churches_are_not_found(as_user, db) -> None:
    db.tables["organizations"][0]["is_public"] = False
    db.tables["organizations"][1]["status"] = "pending"
    assert as_user(OUTSIDER).get("/public/orgs", params={"q": "grace"}).json() == []
    assert as_user(OUTSIDER).get("/public/orgs", params={"q": "hope"}).json() == []


# Mark complete and delete


def test_a_leader_marks_a_session_complete_and_it_leaves_the_schedule(as_user, db) -> None:
    assert as_user(PASTOR).post(f"{BASE}/{SESSION_GRACE}/complete").status_code == 204
    assert grace_session(db)["status"] == "ended"
    listed = [s["id"] for s in as_user(MEMBER).get(BASE).json()]
    assert SESSION_GRACE not in listed
    again = as_user(PASTOR).post(f"{BASE}/{SESSION_GRACE}/complete")
    assert again.status_code == 409


def test_members_cannot_complete_or_delete(as_user) -> None:
    assert as_user(MEMBER).post(f"{BASE}/{SESSION_GRACE}/complete").status_code == 403
    assert as_user(MEMBER).delete(f"{BASE}/{SESSION_GRACE}").status_code == 403


def test_a_leader_deletes_a_session(as_user, db) -> None:
    assert as_user(PASTOR).delete(f"{BASE}/{SESSION_GRACE}").status_code == 204
    assert all(r["id"] != SESSION_GRACE for r in db.tables["sessions"])


def test_a_live_session_or_one_with_recordings_is_not_deleted(as_user, db) -> None:
    grace_session(db)["status"] = "live"
    assert as_user(PASTOR).delete(f"{BASE}/{SESSION_GRACE}").status_code == 409
    grace_session(db)["status"] = "ended"
    db.tables["recordings"] = [{"id": "rec-1", "org_id": GRACE, "session_id": SESSION_GRACE}]
    refused = as_user(PASTOR).delete(f"{BASE}/{SESSION_GRACE}")
    assert refused.status_code == 409
    assert "recordings" in refused.json()["error"]["message"]


def test_another_churchs_session_cannot_be_deleted(as_user, db) -> None:
    assert as_user(PASTOR).delete(f"{BASE}/{SESSION_HOPE}").status_code == 404
    assert any(r["id"] == SESSION_HOPE for r in db.tables["sessions"])


# Share links


def share_link(as_user) -> str:
    response = as_user(PASTOR).get(f"{BASE}/{SESSION_GRACE}/share-link")
    assert response.status_code == 200
    body = response.json()
    assert body["url"].endswith(f"/invite/session/{body['token']}")
    return body["token"]


def test_only_leaders_get_the_share_link(as_user) -> None:
    assert as_user(MEMBER).get(f"{BASE}/{SESSION_GRACE}/share-link").status_code == 403
    assert share_link(as_user) == share_link(as_user)  # the same link each time


def test_new_sessions_each_get_their_own_link(as_user, db) -> None:
    body = {"title": "Tuesday study", "startsAt": "2027-01-05T18:00:00+00:00", "repeatWeekly": 2}
    first = as_user(PASTOR).post(BASE, json=body).json()
    tokens = {
        r["share_token"]
        for r in db.tables["sessions"]
        if r.get("recurrence_id") == first["recurrenceId"]
    }
    assert len(tokens) == 3 and all(tokens)


def test_the_link_shows_the_church_and_session_to_anyone(as_user) -> None:
    token = share_link(as_user)
    preview = as_user(OUTSIDER).get(f"/public/session-links/{token}")
    assert preview.status_code == 200
    assert preview.json()["church"]["slug"] == "grace"
    assert preview.json()["session"]["title"] == "Grace study"
    assert "roomName" not in preview.json()["session"]
    assert as_user(OUTSIDER).get("/public/session-links/not-a-real-token-123").status_code == 404


def test_a_newcomer_joins_the_church_and_the_session(as_user, db) -> None:
    token = share_link(as_user)
    accepted = as_user(OUTSIDER).post(f"/session-links/{token}/accept")
    assert accepted.status_code == 200
    body = accepted.json()
    assert body["slug"] == "grace" and body["joinedChurch"] is True and body["registered"]
    assert membership_of(db, OUTSIDER)["status"] == "active"
    assert membership_of(db, OUTSIDER)["role"] == "member"
    who = [r["profile_id"] for r in db.tables["session_registrations"]]
    assert str(OUTSIDER.id) in who


def test_a_member_just_says_they_are_coming(as_user, db) -> None:
    token = share_link(as_user)
    body = as_user(MEMBER).post(f"/session-links/{token}/accept").json()
    assert body["joinedChurch"] is False and body["registered"] is True
    assert as_user(MEMBER).post(f"/session-links/{token}/accept").status_code == 200


def test_a_waiting_join_request_is_let_in_by_the_link(as_user, db) -> None:
    token = share_link(as_user)
    body = as_user(PENDING).post(f"/session-links/{token}/accept").json()
    assert body["joinedChurch"] is True
    assert membership_of(db, PENDING)["status"] == "active"


def test_a_suspended_person_is_not_let_back_in(as_user, db) -> None:
    token = share_link(as_user)
    membership_of(db, MEMBER)["status"] = "suspended"
    assert as_user(MEMBER).post(f"/session-links/{token}/accept").status_code == 403


def test_a_full_session_still_lets_the_newcomer_into_the_church(as_user, db) -> None:
    token = share_link(as_user)
    grace_session(db)["capacity"] = 1
    as_user(MEMBER).put(f"{BASE}/{SESSION_GRACE}/registration")
    body = as_user(OUTSIDER).post(f"/session-links/{token}/accept").json()
    assert body["joinedChurch"] is True and body["full"] is True and not body["registered"]


def test_a_finished_session_link_does_not_add_anyone(as_user, db) -> None:
    token = share_link(as_user)
    grace_session(db)["status"] = "cancelled"
    assert as_user(OUTSIDER).post(f"/session-links/{token}/accept").status_code == 409
    assert membership_of(db, OUTSIDER) is None
