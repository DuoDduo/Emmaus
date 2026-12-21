"""Microphone settings: chosen when a session is planned, enforced in the join token,
and changed live by leaders (mute everyone, only hosts may speak, let one person speak)."""

import base64
import json
from types import SimpleNamespace

from tests.test_tenancy import (
    ADMIN,
    GRACE,
    MEMBER,
    OWNER,
    PASTOR,
    SESSION_GRACE,
)
from tests.test_tenancy import person as tenant_person

BASE = "/orgs/grace/sessions"
ROOM = f"{BASE}/{SESSION_GRACE}/room"
JOIN = f"{BASE}/{SESSION_GRACE}/join"


def claims(token: str) -> dict:
    payload = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def grace(db) -> dict:
    return next(r for r in db.tables["sessions"] if r["id"] == SESSION_GRACE)


def join_as(as_user, db, user) -> dict:
    grace(db)["waiting_room"] = False
    response = as_user(user).post(JOIN)
    assert response.status_code == 200
    return response.json()


def person(identity, role, mic_on=True) -> SimpleNamespace:
    tracks = [SimpleNamespace(type=0, muted=not mic_on, sid=f"TR_{identity}")]
    return SimpleNamespace(
        identity=str(identity), metadata=json.dumps({"role": role}), tracks=tracks
    )


def test_the_setting_is_chosen_when_planning(as_user, db) -> None:
    body = {"title": "Prayer night", "startsAt": "2027-01-05T18:00:00+00:00"}
    default = as_user(PASTOR).post(BASE, json=body).json()
    assert default["micPolicy"] == "open"
    chosen = as_user(PASTOR).post(BASE, json={**body, "micPolicy": "hosts_only"}).json()
    assert chosen["micPolicy"] == "hosts_only"
    bad = as_user(PASTOR).post(BASE, json={**body, "micPolicy": "loud"})
    assert bad.status_code == 422


def test_open_mics_join_with_the_mic_on(as_user, db) -> None:
    joined = join_as(as_user, db, MEMBER)
    assert joined["startMuted"] is False
    assert "microphone" in claims(joined["token"])["video"]["canPublishSources"]


def test_muted_on_join_lets_members_unmute(as_user, db) -> None:
    grace(db)["mic_policy"] = "muted_on_join"
    joined = join_as(as_user, db, MEMBER)
    assert joined["startMuted"] is True
    assert "microphone" in claims(joined["token"])["video"]["canPublishSources"]


def test_hosts_only_takes_the_microphone_out_of_members_tokens(as_user, db) -> None:
    grace(db)["mic_policy"] = "hosts_only"
    joined = join_as(as_user, db, MEMBER)
    assert joined["startMuted"] is True
    assert "microphone" not in claims(joined["token"])["video"]["canPublishSources"]


def test_every_leader_and_the_host_keep_their_microphone(as_user, db) -> None:
    grace(db)["mic_policy"] = "hosts_only"
    leader = tenant_person(8, "Gina")
    db.tables["organization_members"].append(
        {"org_id": GRACE, "profile_id": str(leader.id), "role": "leader", "status": "active"}
    )
    for user in (leader, PASTOR, ADMIN, OWNER):  # OWNER is also this session's host
        joined = join_as(as_user, db, user)
        assert joined["startMuted"] is False
        assert claims(joined["token"])["video"].get("canPublishSources") is None


def test_mute_everyone_leaves_hosts_alone(as_user, db, fakes) -> None:
    fakes["livekit"].participants = [person(MEMBER.id, "member"), person(PASTOR.id, "pastor")]
    response = as_user(PASTOR).post(f"{ROOM}/mute-all")
    assert response.json() == {"muted": 1}
    mutes = [call[1] for call in fakes["livekit"].calls if call[0] == "mute"]
    assert [m.identity for m in mutes] == [str(MEMBER.id)]
    assert db.tables["audit_logs"][-1]["action"] == "room.muted_all"


def test_switching_to_hosts_only_mutes_and_locks_guests(as_user, db, fakes) -> None:
    fakes["livekit"].participants = [person(MEMBER.id, "member"), person(ADMIN.id, "admin")]
    response = as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "hosts_only"})
    assert response.status_code == 204
    assert grace(db)["mic_policy"] == "hosts_only"
    updates = [call[1] for call in fakes["livekit"].calls if call[0] == "update_participant"]
    assert [u.identity for u in updates] == [str(MEMBER.id)]
    assert 2 not in list(updates[0].permission.can_publish_sources)  # 2 is MICROPHONE


def test_letting_everyone_unmute_gives_the_microphone_back(as_user, db, fakes) -> None:
    grace(db)["mic_policy"] = "hosts_only"
    fakes["livekit"].participants = [person(MEMBER.id, "member", mic_on=False)]
    as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "muted_on_join"})
    update = [call[1] for call in fakes["livekit"].calls if call[0] == "update_participant"][0]
    assert 2 in list(update.permission.can_publish_sources)


def test_a_leader_lets_one_person_speak_and_stops_them(as_user, db, fakes) -> None:
    fakes["livekit"].tracks = [SimpleNamespace(type=0, muted=False, sid="TR_mic")]
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    granted = [c[1] for c in fakes["livekit"].calls if c[0] == "update_participant"][-1]
    assert 2 in list(granted.permission.can_publish_sources)
    assert as_user(PASTOR).post(path, json={"allowed": False}).status_code == 204
    revoked = [c[1] for c in fakes["livekit"].calls if c[0] == "update_participant"][-1]
    assert 2 not in list(revoked.permission.can_publish_sources)
    assert any(c[0] == "mute" for c in fakes["livekit"].calls)


def test_members_cannot_use_the_host_controls(as_user, fakes) -> None:
    assert as_user(MEMBER).post(f"{ROOM}/mute-all").status_code == 403
    policy = as_user(MEMBER).put(f"{ROOM}/mic-policy", json={"micPolicy": "open"})
    assert policy.status_code == 403
    speak = as_user(MEMBER).post(f"{ROOM}/participants/{MEMBER.id}/speak", json={"allowed": True})
    assert speak.status_code == 403
