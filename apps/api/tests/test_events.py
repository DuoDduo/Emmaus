"""Weekly repeating sessions, cancelling the rest of a series, and registration with
limited places, including church isolation."""

from datetime import datetime

from tests.test_tenancy import ADMIN, MEMBER, OWNER, PASTOR, SESSION_GRACE, SESSION_HOPE

BASE = "/orgs/grace/sessions"


def weekly(as_user, repeat: int = 3, **extra) -> dict:
    body = {
        "title": "Tuesday study",
        "startsAt": "2027-01-05T18:00:00+00:00",
        "endsAt": "2027-01-05T19:00:00+00:00",
        "repeatWeekly": repeat,
        **extra,
    }
    response = as_user(PASTOR).post(BASE, json=body)
    assert response.status_code == 201
    return response.json()


def series_rows(db, recurrence_id: str) -> list[dict]:
    rows = [r for r in db.tables["sessions"] if r.get("recurrence_id") == recurrence_id]
    return sorted(rows, key=lambda r: r["starts_at"])


def test_a_weekly_session_is_planned_as_a_series(as_user, db) -> None:
    first = weekly(as_user)
    rows = series_rows(db, first["recurrenceId"])
    starts = [datetime.fromisoformat(r["starts_at"]).day for r in rows]
    assert starts == [5, 12, 19, 26]
    assert all(datetime.fromisoformat(r["ends_at"]).hour == 19 for r in rows)
    assert {r["title"] for r in rows} == {"Tuesday study"}


def test_repeats_are_limited_to_half_a_year(as_user) -> None:
    body = {"title": "Forever", "startsAt": "2027-01-05T18:00:00+00:00", "repeatWeekly": 27}
    assert as_user(PASTOR).post(BASE, json=body).status_code == 422


def test_cancelling_with_following_cancels_the_rest_of_the_series(as_user, db) -> None:
    first = weekly(as_user)
    rows = series_rows(db, first["recurrenceId"])
    response = as_user(PASTOR).post(f"{BASE}/{rows[1]['id']}/cancel?following=true")
    assert response.status_code == 204
    assert [r["status"] for r in series_rows(db, first["recurrenceId"])] == [
        "scheduled",
        "cancelled",
        "cancelled",
        "cancelled",
    ]


def test_cancelling_one_leaves_the_others(as_user, db) -> None:
    first = weekly(as_user, repeat=1)
    assert as_user(PASTOR).post(f"{BASE}/{first['id']}/cancel").status_code == 204
    statuses = [r["status"] for r in series_rows(db, first["recurrenceId"])]
    assert statuses == ["cancelled", "scheduled"]


def test_registration_respects_the_places(as_user, db) -> None:
    session = weekly(as_user, repeat=0, capacity=1)
    path = f"{BASE}/{session['id']}/registration"

    taken = as_user(MEMBER).put(path)
    assert taken.status_code == 200
    assert taken.json() == {"capacity": 1, "registeredCount": 1, "registered": True, "full": True}
    assert as_user(MEMBER).put(path).json()["registeredCount"] == 1  # twice is harmless

    full = as_user(ADMIN).put(path)
    assert full.status_code == 409 and full.json()["error"]["message"] == "This session is full"

    assert as_user(MEMBER).delete(path).json()["registered"] is False
    assert as_user(ADMIN).put(path).json()["registered"] is True


def test_leaders_see_who_is_coming_members_do_not(as_user) -> None:
    as_user(MEMBER).put(f"{BASE}/{SESSION_GRACE}/registration")
    as_user(OWNER).put(f"{BASE}/{SESSION_GRACE}/registration")
    names = as_user(PASTOR).get(f"{BASE}/{SESSION_GRACE}/registrations").json()
    assert [n["displayName"] for n in names] == ["Cara", "Olu"]
    assert as_user(MEMBER).get(f"{BASE}/{SESSION_GRACE}/registrations").status_code == 403
    status = as_user(MEMBER).get(f"{BASE}/{SESSION_GRACE}/registration").json()
    assert status["registered"] is True and status["capacity"] is None


def test_a_cancelled_session_takes_no_registrations(as_user, db) -> None:
    db.tables["sessions"][0]["status"] = "cancelled"
    assert as_user(MEMBER).put(f"{BASE}/{SESSION_GRACE}/registration").status_code == 409


def test_another_churchs_session_cannot_be_registered_for(as_user, db) -> None:
    assert as_user(MEMBER).put(f"{BASE}/{SESSION_HOPE}/registration").status_code == 404
    assert as_user(PASTOR).get(f"{BASE}/{SESSION_HOPE}/registrations").status_code == 404
    assert not db.tables.get("session_registrations")
