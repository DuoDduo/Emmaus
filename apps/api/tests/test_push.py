"""Phones: registering, whose they are, who gets a push, and forgetting ones that are gone."""

import asyncio
from datetime import UTC, datetime, timedelta

from app.clients.push import PushError
from app.services import push as service
from tests.test_tenancy import HOPE_MEMBER, MEMBER, PASTOR, SESSION_GRACE

ANNOUNCE = "/orgs/grace/announcements"
HELLO = {"title": "Prayer tonight", "body": "Come at seven.", "sendEmail": False}


def token(name: str) -> str:
    return f"ExponentPushToken[{name}]"


def add_phone(client, name: str = "phone-one") -> str:
    body = {"token": token(name), "platform": "android"}
    response = client.post("/me/devices", json=body)
    assert response.status_code == 201
    assert "token" not in response.json()
    return response.json()["id"]


def test_only_real_expo_tokens_are_accepted(as_user) -> None:
    client = as_user(MEMBER)
    for bad in ("", "https://example.com", "ExponentPushToken[]", "ExponentPushToken[a b]"):
        body = {"token": bad, "platform": "android"}
        assert client.post("/me/devices", json=body).status_code == 422


def test_a_phone_belongs_to_whoever_signed_in_last(as_user, db) -> None:
    first = add_phone(as_user(MEMBER))
    second = add_phone(as_user(PASTOR))
    assert first == second
    assert [d["profile_id"] for d in db.tables["push_devices"]] == [str(PASTOR.id)]


def test_people_can_only_remove_their_own_phones(as_user, db) -> None:
    device = add_phone(as_user(MEMBER))
    assert as_user(PASTOR).delete(f"/me/devices/{device}").status_code == 404
    assert len(db.tables["push_devices"]) == 1
    assert as_user(MEMBER).delete(f"/me/devices/{device}").status_code == 204
    assert db.tables["push_devices"] == []


def test_signing_out_everywhere_forgets_all_of_your_phones_only(as_user, db) -> None:
    add_phone(as_user(MEMBER), "a")
    add_phone(as_user(MEMBER), "b")
    add_phone(as_user(PASTOR), "c")
    assert as_user(MEMBER).delete("/me/devices").status_code == 204
    assert [d["token"] for d in db.tables["push_devices"]] == [token("c")]


def test_an_announcement_reaches_this_churchs_phones_only(as_user, fakes) -> None:
    add_phone(as_user(MEMBER), "member")
    add_phone(as_user(HOPE_MEMBER), "another-church")
    assert as_user(PASTOR).post(ANNOUNCE, json=HELLO).status_code == 201
    [message] = fakes["push"].sent
    assert message["to"] == token("member")
    assert message["title"] == "Prayer tonight"
    assert message["data"] == {"link": "/c/grace/notifications"}


def test_no_push_for_someone_who_turned_notifications_off(as_user, fakes) -> None:
    add_phone(as_user(MEMBER))
    as_user(MEMBER).patch("/orgs/grace/notification-preferences", json={"inApp": False})
    as_user(PASTOR).post(ANNOUNCE, json=HELLO)
    assert fakes["push"].sent == []


def test_live_now_reaches_phones_but_not_the_person_who_started(as_user, fakes) -> None:
    add_phone(as_user(MEMBER), "member")
    add_phone(as_user(PASTOR), "starter")
    as_user(PASTOR).post(f"/orgs/grace/sessions/{SESSION_GRACE}/join")
    [message] = fakes["push"].sent
    assert message["to"] == token("member")
    assert message["data"]["link"] == f"/c/grace/sessions/{SESSION_GRACE}"


def test_a_failed_push_does_not_stop_the_notice(as_user, db, fakes) -> None:
    add_phone(as_user(MEMBER))
    fakes["push"].fail_with = PushError("down")
    assert as_user(PASTOR).post(ANNOUNCE, json=HELLO).status_code == 201
    assert any(n["profile_id"] == str(MEMBER.id) for n in db.tables["notifications"])


def test_a_phone_expo_says_is_gone_is_forgotten(as_user, db, fakes) -> None:
    add_phone(as_user(MEMBER))
    fakes["push"].gone.add(token("phone-one"))
    as_user(PASTOR).post(ANNOUNCE, json=HELLO)
    assert db.tables["push_devices"] == []


def test_receipts_remove_phones_that_are_gone_and_clear_the_rest(as_user, db, fakes) -> None:
    add_phone(as_user(MEMBER), "kept")
    add_phone(as_user(MEMBER), "gone")
    as_user(PASTOR).post(ANNOUNCE, json=HELLO)
    tickets = {d["token"]: d["ticket_id"] for d in db.tables["push_devices"]}
    fakes["push"].answers = {
        tickets[token("kept")]: {"status": "ok"},
        tickets[token("gone")]: {
            "status": "error",
            "details": {"error": "DeviceNotRegistered"},
        },
    }
    # Too early: Expo asks for some minutes first.
    early = asyncio.run(service.check_receipts(db, fakes["push"]))
    assert early == {"checked": 0, "removed": 0}
    later = datetime.now(UTC) + timedelta(hours=1)
    done = asyncio.run(service.check_receipts(db, fakes["push"], later))
    assert done == {"checked": 2, "removed": 1}
    [left] = db.tables["push_devices"]
    assert left["token"] == token("kept") and left["ticket_id"] is None
