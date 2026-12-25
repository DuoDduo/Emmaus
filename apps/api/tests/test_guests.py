"""Guests join one session from its share link with a name and email, no account. They
use the same waiting room, chat and raised hands as members, show with their name, can be
removed, and can ask to come back. A guest never becomes a church member."""

from tests.test_tenancy import GRACE, MEMBER, OUTSIDER, PASTOR, SESSION_GRACE

ROOM = f"/orgs/grace/sessions/{SESSION_GRACE}/room"


def grace_session(db) -> dict:
    return next(r for r in db.tables["sessions"] if r["id"] == SESSION_GRACE)


def link(as_user, db, *, guests: bool = True) -> str:
    grace_session(db)["allow_guests"] = guests
    return as_user(PASTOR).get(f"/orgs/grace/sessions/{SESSION_GRACE}/share-link").json()["token"]


def ask(client, token: str, name: str = "Tunde", email: str = "Tunde@Example.com"):
    return client.post(
        f"/public/session-links/{token}/guests", json={"name": name, "email": email}
    )


def guest_call(client, token: str, guest: dict, path: str, method: str = "post", **kw):
    url = f"/public/session-links/{token}/guests/{guest['guestId']}{path}"
    return getattr(client, method)(url, headers={"X-Guest-Key": guest["key"]}, **kw)


def test_guests_only_join_sessions_that_allow_them(as_user, db, fakes) -> None:
    token = link(as_user, db, guests=False)
    assert ask(as_user(OUTSIDER), token).status_code == 403
    preview = as_user(OUTSIDER).get(f"/public/session-links/{token}").json()
    assert preview["session"]["allowGuests"] is False


def test_a_guest_waits_then_a_leader_sees_their_name_and_lets_them_in(as_user, db, fakes) -> None:
    token = link(as_user, db)
    client = as_user(OUTSIDER)
    guest = ask(client, token).json()
    assert guest["status"] == "waiting" and guest["key"]
    assert guest_call(client, token, guest, "/join").json()["status"] == "waiting"

    waiting = as_user(PASTOR).get(f"{ROOM}/waiting").json()
    assert [(w["displayName"], w["isGuest"]) for w in waiting] == [("Tunde (guest)", True)]
    identity = waiting[0]["profileId"]
    assert identity == f"guest_{guest['guestId']}"

    assert as_user(PASTOR).post(f"{ROOM}/waiting/{identity}/admit").status_code == 204
    joined = guest_call(client, token, guest, "/join").json()
    assert joined["status"] == "admitted" and joined["token"]
    assert joined["startMuted"] is True
    assert joined["identity"] == identity

    # Never a member: no church membership was made for a guest.
    assert not any(
        r["org_id"] == GRACE and r.get("profile_id") == str(OUTSIDER.id)
        for r in db.tables["organization_members"]
    )
    stored = db.tables["session_guests"][0]
    assert stored["email"] == "tunde@example.com" and "key" not in stored


def test_a_wrong_key_is_refused(as_user, db, fakes) -> None:
    token = link(as_user, db)
    guest = ask(as_user(OUTSIDER), token).json()
    guest["key"] = "not-the-key"
    assert guest_call(as_user(OUTSIDER), token, guest, "/join").status_code == 401


def test_guest_rejoin_keeps_speaking_block_and_reads_scripture(as_user, db, fakes) -> None:
    import base64
    import json

    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    client = as_user(OUTSIDER)
    guest = ask(client, token).json()
    identity = f"guest_{guest['guestId']}"
    assert guest_call(client, token, guest, "/join").json()["startMuted"] is True
    assert (
        as_user(PASTOR)
        .post(f"{ROOM}/participants/{identity}/speak", json={"allowed": False})
        .status_code
        == 204
    )
    joined = guest_call(client, token, guest, "/join").json()
    payload = joined["token"].split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    assert "microphone" not in claims["video"]["canPublishSources"]
    state = {"reference": "John 3:16", "translation": ""}
    assert as_user(PASTOR).put(f"{ROOM}/scripture", json=state).status_code == 204
    assert guest_call(client, token, guest, "/scripture", "get").json() == state
    guest["key"] = "wrong"
    assert guest_call(client, token, guest, "/scripture", "get").status_code == 401


def test_without_a_waiting_room_guests_go_straight_in(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    guest = ask(as_user(OUTSIDER), token).json()
    assert guest["status"] == "admitted"


def test_guests_chat_and_raise_hands_by_name(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    client = as_user(OUTSIDER)
    guest = ask(client, token).json()
    sent = guest_call(client, token, guest, "/messages", json={"body": "Hello all"})
    assert sent.status_code == 201
    assert sent.json()["displayName"] == "Tunde (guest)"
    listed = as_user(PASTOR).get(f"{ROOM}/messages").json()
    assert listed[-1]["displayName"] == "Tunde (guest)"

    assert (
        guest_call(client, token, guest, "/hand", "put", json={"raised": True}).status_code == 204
    )
    hands = as_user(PASTOR).get(f"{ROOM}/hands").json()
    assert [(h["displayName"], h["isGuest"]) for h in hands] == [("Tunde (guest)", True)]
    identity = hands[0]["profileId"]
    assert as_user(PASTOR).post(f"{ROOM}/hands/{identity}/lower").status_code == 204
    assert as_user(PASTOR).get(f"{ROOM}/hands").json() == []


def test_a_removed_guest_can_ask_again_and_wait(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    client = as_user(OUTSIDER)
    guest = ask(client, token).json()
    identity = f"guest_{guest['guestId']}"
    assert as_user(PASTOR).post(f"{ROOM}/participants/{identity}/remove").status_code == 204
    removal = [call for call in fakes["livekit"].calls if call[0] == "remove"][-1][1]
    assert removal.identity == identity
    assert guest_call(client, token, guest, "/join").status_code == 403

    again = ask(client, token).json()  # same email: same guest, new key
    assert again["guestId"] == guest["guestId"] and again["status"] == "waiting"
    assert len(db.tables["session_guests"]) == 1
    assert [w["profileId"] for w in as_user(PASTOR).get(f"{ROOM}/waiting").json()] == [identity]


def test_members_cannot_use_guest_calls_without_a_key(as_user, db, fakes) -> None:
    token = link(as_user, db)
    guest = ask(as_user(OUTSIDER), token).json()
    url = f"/public/session-links/{token}/guests/{guest['guestId']}/messages"
    assert as_user(MEMBER).get(url).status_code == 401


def test_a_flood_of_new_guests_is_slowed_down(as_user, db, fakes) -> None:
    from app.services.guests import GUEST_REQUESTS_PER_MINUTE

    token = link(as_user, db)
    client = as_user(OUTSIDER)
    for n in range(GUEST_REQUESTS_PER_MINUTE):
        assert ask(client, token, name=f"Guest {n}", email=f"g{n}@example.com").status_code == 201
    too_many = ask(client, token, name="One more", email="late@example.com")
    assert too_many.status_code == 429
    # Someone already asking can still ask again (a new key on a new phone).
    assert ask(client, token, name="Guest 0", email="g0@example.com").status_code == 201


def test_guests_read_the_bible_only_once_let_in(as_user, db, fakes) -> None:
    token = link(as_user, db)
    guest = ask(as_user(OUTSIDER), token).json()
    passage = "/bible/passage?ref=Luke 24:13-15"
    client = as_user(OUTSIDER)
    assert guest_call(client, token, guest, passage, "get").status_code == 403
    assert guest_call(client, token, guest, "/bible/translations", "get").status_code == 403

    as_user(PASTOR).post(f"{ROOM}/waiting/guest_{guest['guestId']}/admit")
    client = as_user(OUTSIDER)
    read = guest_call(client, token, guest, passage, "get")
    assert read.status_code == 200
    assert read.json()["passageId"] == "LUK.24.13-LUK.24.15"
    listed = guest_call(client, token, guest, "/bible/translations", "get")
    assert listed.status_code == 200 and listed.json()["translations"]

    guest["key"] = "not-the-key"
    assert guest_call(client, token, guest, passage, "get").status_code == 401
