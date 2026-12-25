"""The live room: server-enforced waiting room, chat with a rate limit, the hand-raise
queue and leader controls through LiveKit, all scoped to one church."""

from types import SimpleNamespace

from tests.test_tenancy import (
    GRACE,
    HOPE_MEMBER,
    MEMBER,
    OUTSIDER,
    PASTOR,
    PENDING,
    SESSION_GRACE,
    SESSION_HOPE,
)

ROOM = f"/orgs/grace/sessions/{SESSION_GRACE}/room"
JOIN = f"/orgs/grace/sessions/{SESSION_GRACE}/join"


def everyone_waits(db) -> None:
    db.tables["sessions"][0]["members_wait"] = True


def admit_member(as_user, db) -> None:
    everyone_waits(db)
    assert as_user(MEMBER).post(JOIN).json()["status"] == "waiting"
    assert as_user(PASTOR).post(f"{ROOM}/waiting/{MEMBER.id}/admit").status_code == 204


def go_live(db) -> None:
    db.tables["sessions"][0]["status"] = "live"


def test_members_go_straight_in_once_a_leader_has_started(as_user, db, fakes) -> None:
    early = as_user(MEMBER).post(JOIN).json()
    assert (early["status"], early["reason"], early["token"]) == ("waiting", "not_started", None)
    # Being early starts nothing, tells nobody, and gives leaders nothing to approve.
    assert db.tables["sessions"][0]["status"] == "scheduled"
    assert as_user(PASTOR).get(f"{ROOM}/waiting").json() == []
    as_user(PASTOR).post(JOIN)
    inside = as_user(MEMBER).post(JOIN).json()
    assert inside["status"] == "admitted" and inside["token"] and inside["reason"] is None


def test_only_this_churchs_active_members_go_straight_in(as_user, db, fakes) -> None:
    go_live(db)
    for person in (PENDING, OUTSIDER, HOPE_MEMBER):
        assert as_user(person).post(JOIN).status_code == 403


def test_a_removed_member_does_not_come_straight_back(as_user, db, fakes) -> None:
    go_live(db)
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"
    as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/remove")
    for _ in range(2):
        again = as_user(MEMBER).post(JOIN).json()
        assert (again["status"], again["reason"]) == ("waiting", "approval")
    as_user(PASTOR).post(f"{ROOM}/waiting/{MEMBER.id}/admit")
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"


def test_leaders_choose_whether_members_wait(as_user, db, fakes) -> None:
    path = f"/orgs/grace/sessions/{SESSION_GRACE}"
    go_live(db)
    assert as_user(MEMBER).patch(path, json={"membersWait": True}).status_code == 403
    assert as_user(PASTOR).patch(path, json={"membersWait": True}).json()["membersWait"] is True
    assert as_user(MEMBER).post(JOIN).json()["reason"] == "approval"
    as_user(PASTOR).patch(path, json={"membersWait": False})
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"


def test_members_wait_when_a_leader_lets_each_one_in(as_user, db, fakes) -> None:
    everyone_waits(db)
    go_live(db)
    waiting = as_user(MEMBER).post(JOIN).json()
    assert (waiting["status"], waiting["reason"]) == ("waiting", "approval")
    assert waiting["token"] is None
    queue = as_user(PASTOR).get(f"{ROOM}/waiting").json()
    assert [p["displayName"] for p in queue] == ["Cara"]
    as_user(PASTOR).post(f"{ROOM}/waiting/{MEMBER.id}/admit")
    admitted = as_user(MEMBER).post(JOIN).json()
    assert admitted["status"] == "admitted" and admitted["token"]
    assert db.tables["audit_logs"][-1]["action"] == "room.admitted"


def test_leaders_skip_the_waiting_room(as_user, db, fakes) -> None:
    response = as_user(PASTOR).post(JOIN).json()
    assert response["status"] == "admitted" and response["token"]
    assert db.tables["sessions"][0]["status"] == "live"


def test_no_waiting_room_means_straight_in(as_user, db, fakes) -> None:
    db.tables["sessions"][0]["waiting_room"] = False
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"


def test_admit_all_lets_everyone_in(as_user, db, fakes) -> None:
    everyone_waits(db)
    as_user(MEMBER).post(JOIN)
    assert as_user(PASTOR).post(f"{ROOM}/waiting/admit-all").json() == {"admitted": 1}


def test_turned_away_people_can_ask_again_and_wait(as_user, db, fakes) -> None:
    everyone_waits(db)
    as_user(MEMBER).post(JOIN)
    as_user(PASTOR).post(f"{ROOM}/waiting/{MEMBER.id}/deny")
    again = as_user(MEMBER).post(JOIN).json()
    assert again["status"] == "waiting" and again["token"] is None
    queue = as_user(PASTOR).get(f"{ROOM}/waiting").json()
    assert [p["displayName"] for p in queue] == ["Cara"]


def test_members_cannot_use_leader_controls(as_user, fakes) -> None:
    client = as_user(MEMBER)
    assert client.get(f"{ROOM}/waiting").status_code == 403
    assert client.post(f"{ROOM}/participants/{PASTOR.id}/mute").status_code == 403
    assert client.post(f"{ROOM}/participants/{PASTOR.id}/remove").status_code == 403
    assert client.post(f"{ROOM}/end").status_code == 403


def test_another_churchs_room_is_out_of_reach(as_user, fakes) -> None:
    hope_room = f"/orgs/grace/sessions/{SESSION_HOPE}/room"
    assert as_user(PASTOR).get(f"{hope_room}/waiting").status_code == 404
    assert as_user(HOPE_MEMBER).get(f"{ROOM}/messages").status_code == 403


def test_chat_is_for_people_in_the_room_and_is_saved(as_user, db, fakes) -> None:
    go_live(db)
    body = {"body": "Amen!"}
    assert as_user(MEMBER).post(f"{ROOM}/messages", json=body).status_code == 403
    admit_member(as_user, db)
    sent = as_user(MEMBER).post(f"{ROOM}/messages", json=body)
    assert sent.status_code == 201 and sent.json()["displayName"] == "Cara"
    stored = db.tables["room_messages"][0]
    assert stored["org_id"] == GRACE and stored["body"] == "Amen!"
    listed = as_user(PASTOR).get(f"{ROOM}/messages").json()
    assert [m["body"] for m in listed] == ["Amen!"]


def test_chat_is_rate_limited(as_user, db, fakes) -> None:
    go_live(db)
    admit_member(as_user, db)
    client = as_user(MEMBER)
    codes = [client.post(f"{ROOM}/messages", json={"body": f"m{i}"}).status_code for i in range(6)]
    assert codes == [201, 201, 201, 201, 201, 429]


def test_chat_works_before_a_leader_arrives(as_user, db, fakes) -> None:
    # No waiting room: members can enter early, while the session is still scheduled.
    db.tables["sessions"][0]["waiting_room"] = False
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"
    response = as_user(MEMBER).post(f"{ROOM}/messages", json={"body": "Early"})
    assert response.status_code == 201


def test_chat_closes_when_the_session_is_over(as_user, db, fakes) -> None:
    db.tables["sessions"][0]["status"] = "ended"
    response = as_user(PASTOR).post(f"{ROOM}/messages", json={"body": "Hello"})
    assert response.status_code == 409
    assert "chat is closed" in response.text


def test_leaders_can_remove_a_message(as_user, db, fakes) -> None:
    go_live(db)
    message = as_user(PASTOR).post(f"{ROOM}/messages", json={"body": "Oops"}).json()
    assert as_user(PASTOR).delete(f"{ROOM}/messages/{message['id']}").status_code == 204
    assert as_user(PASTOR).get(f"{ROOM}/messages").json() == []


def test_raised_hands_form_a_queue_leaders_can_clear(as_user, db, fakes) -> None:
    admit_member(as_user, db)
    assert as_user(MEMBER).put(f"{ROOM}/hand", json={"raised": True}).status_code == 204
    as_user(PASTOR).put(f"{ROOM}/hand", json={"raised": True})
    queue = as_user(PASTOR).get(f"{ROOM}/hands").json()
    assert [h["displayName"] for h in queue] == ["Cara", "Ben"]
    as_user(PASTOR).post(f"{ROOM}/hands/{MEMBER.id}/lower")
    assert [h["displayName"] for h in as_user(PASTOR).get(f"{ROOM}/hands").json()] == ["Ben"]


def test_mute_uses_livekit_on_microphone_tracks_only(as_user, fakes) -> None:
    fakes["livekit"].tracks = [
        SimpleNamespace(type=0, source=2, muted=False, sid="TR_mic"),
        SimpleNamespace(type=1, source=1, muted=False, sid="TR_cam"),
        SimpleNamespace(type=0, source=4, muted=False, sid="TR_screen_audio"),
    ]
    response = as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/mute")
    assert response.json() == {"muted": 1}
    mutes = [call for call in fakes["livekit"].calls if call[0] == "mute"]
    assert mutes[0][1].track_sid == "TR_mic" and mutes[0][1].muted is True


def test_removed_people_are_disconnected_and_can_be_let_back(as_user, db, fakes) -> None:
    admit_member(as_user, db)
    assert as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/remove").status_code == 204
    removal = [call for call in fakes["livekit"].calls if call[0] == "remove"][0][1]
    assert removal.identity == str(MEMBER.id) and removal.room == "room_5a00"
    assert db.tables["audit_logs"][-1]["action"] == "room.removed"
    # Not shut out: they wait, and a leader can let them back in.
    assert as_user(MEMBER).post(JOIN).json()["status"] == "waiting"
    assert as_user(PASTOR).post(f"{ROOM}/waiting/{MEMBER.id}/admit").status_code == 204
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"


def test_removal_keeps_people_waiting_even_without_a_waiting_room(as_user, db, fakes) -> None:
    db.tables["sessions"][0]["waiting_room"] = False
    assert as_user(MEMBER).post(JOIN).json()["status"] == "admitted"
    as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/remove")
    assert as_user(MEMBER).post(JOIN).json()["status"] == "waiting"
    assert as_user(MEMBER).post(JOIN).json()["status"] == "waiting"  # still a leader's call


def test_ending_closes_the_livekit_room_and_the_session(as_user, db, fakes) -> None:
    go_live(db)
    assert as_user(PASTOR).post(f"{ROOM}/end").status_code == 204
    assert fakes["livekit"].calls[-1][0] == "delete_room"
    assert db.tables["sessions"][0]["status"] == "ended"
    assert as_user(MEMBER).post(JOIN).status_code == 409


def test_livekit_failure_does_not_record_removal_or_end(as_user, db, fakes, monkeypatch) -> None:
    from livekit import api

    async def unavailable(_request):
        raise api.TwirpError("unavailable", "service unavailable", status=503)

    admit_member(as_user, db)
    go_live(db)
    monkeypatch.setattr(fakes["livekit"], "remove_participant", unavailable)
    monkeypatch.setattr(fakes["livekit"], "delete_room", unavailable)
    assert as_user(PASTOR).post(f"{ROOM}/participants/{MEMBER.id}/remove").status_code == 503
    assert as_user(PASTOR).post(f"{ROOM}/end").status_code == 503
    assert db.tables["sessions"][0]["status"] == "live"
    assert all(row["status"] != "removed" for row in db.tables["room_admissions"])


def test_scripture_is_persisted_and_only_leaders_can_change_it(as_user, db, fakes) -> None:
    admit_member(as_user, db)
    state = {"reference": "Luke 24:13", "translation": "fake-bible"}
    assert as_user(PASTOR).put(f"{ROOM}/scripture", json=state).status_code == 204
    assert as_user(MEMBER).get(f"{ROOM}/scripture").json() == state
    assert as_user(MEMBER).put(f"{ROOM}/scripture", json={"reference": None}).status_code == 403
    assert as_user(HOPE_MEMBER).get(f"{ROOM}/scripture").status_code == 403
    assert as_user(PASTOR).put(f"{ROOM}/scripture", json={"reference": None}).status_code == 204
    assert as_user(MEMBER).get(f"{ROOM}/scripture").json()["reference"] is None
