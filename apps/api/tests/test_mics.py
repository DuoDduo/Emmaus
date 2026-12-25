"""Microphone settings: chosen when a session is planned, enforced in the join token,
and changed live by leaders (mute everyone, only hosts may speak, let one person speak)."""

import base64
import json
from types import SimpleNamespace

from livekit import api

from tests.test_tenancy import (
    ADMIN,
    GRACE,
    HOPE_MEMBER,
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
    tracks = [SimpleNamespace(type=0, source=2, muted=not mic_on, sid=f"TR_{identity}")]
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


def test_open_mics_join_muted_with_permission_to_activate(as_user, db) -> None:
    joined = join_as(as_user, db, MEMBER)
    assert joined["startMuted"] is True
    token = claims(joined["token"])
    assert "microphone" in token["video"]["canPublishSources"]
    assert token["exp"] - token["nbf"] <= 600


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
        assert joined["startMuted"] is True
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
    join_as(as_user, db, MEMBER)
    fakes["livekit"].tracks = [SimpleNamespace(type=0, source=2, muted=False, sid="TR_mic")]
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
    assert as_user(MEMBER).post(f"{ROOM}/participants/{MEMBER.id}/mute").status_code == 403


def test_other_church_leader_cannot_control_this_room(as_user, fakes) -> None:
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    assert as_user(HOPE_MEMBER).post(path, json={"allowed": True}).status_code == 403
    assert not fakes["livekit"].calls


def test_policy_change_reports_livekit_failure(as_user, db, fakes, monkeypatch) -> None:
    async def unavailable(_request):
        raise api.TwirpError("unavailable", "service unavailable", status=503)

    monkeypatch.setattr(fakes["livekit"], "list_participants", unavailable)
    grace(db)["mic_policy"] = "open"
    response = as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "hosts_only"})
    assert response.status_code == 503
    assert grace(db)["mic_policy"] == "open"


def test_partial_policy_update_can_be_retried(as_user, db, fakes, monkeypatch) -> None:
    fakes["livekit"].participants = [person(MEMBER.id, "member"), person("other", "member")]
    # Use a valid identity for the second participant, as LiveKit does in Emmaus rooms.
    fakes["livekit"].participants[1].identity = str(tenant_person(8, "Gina").id)
    update = fakes["livekit"].update_participant

    async def fail_one(request):
        if request.identity == str(MEMBER.id):
            raise api.TwirpError("unavailable", "service unavailable", status=503)
        await update(request)

    monkeypatch.setattr(fakes["livekit"], "update_participant", fail_one)
    response = as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "hosts_only"})
    assert response.status_code == 503
    assert grace(db)["mic_policy"] == "hosts_only"
    assert any(call[0] == "update_participant" for call in fakes["livekit"].calls)
    monkeypatch.setattr(fakes["livekit"], "update_participant", update)
    assert (
        as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "hosts_only"}).status_code
        == 204
    )


def test_grant_does_not_unmute_and_revoke_only_mutes_microphone(as_user, db, fakes) -> None:
    join_as(as_user, db, MEMBER)
    grace(db)["mic_policy"] = "hosts_only"
    fakes["livekit"].tracks = [
        SimpleNamespace(source=2, type=0, muted=False, sid="TR_mic"),
        SimpleNamespace(source=4, type=0, muted=False, sid="TR_screen_audio"),
    ]
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    assert not any(call[0] == "mute" for call in fakes["livekit"].calls)
    assert as_user(PASTOR).post(path, json={"allowed": False}).status_code == 204
    mutes = [call[1] for call in fakes["livekit"].calls if call[0] == "mute"]
    assert [(mute.room, mute.identity, mute.track_sid, mute.muted) for mute in mutes] == [
        (grace(db)["room_name"], str(MEMBER.id), "TR_mic", True)
    ]


def test_livestream_audience_cannot_be_granted_microphone(as_user, db, fakes) -> None:
    grace(db)["kind"] = "livestream"
    response = as_user(PASTOR).post(
        f"{ROOM}/participants/{MEMBER.id}/speak", json={"allowed": True}
    )
    assert response.status_code == 409
    assert not any(call[0] == "update_participant" for call in fakes["livekit"].calls)


def test_a_leader_can_be_muted_but_not_kept_from_speaking(as_user, fakes) -> None:
    path = f"{ROOM}/participants/{OWNER.id}"
    assert as_user(PASTOR).post(f"{path}/speak", json={"allowed": False}).status_code == 409
    fakes["livekit"].tracks = [SimpleNamespace(type=0, source=2, muted=False, sid="TR_mic")]
    assert as_user(PASTOR).post(f"{path}/mute").json() == {"muted": 1}


def test_block_survives_rejoin_and_policy_changes(as_user, db, fakes) -> None:
    join_as(as_user, db, MEMBER)
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    assert as_user(PASTOR).post(path, json={"allowed": False}).status_code == 204
    assert as_user(PASTOR).put(f"{ROOM}/mic-policy", json={"micPolicy": "open"}).status_code == 204
    token = claims(as_user(MEMBER).post(JOIN).json()["token"])
    assert "microphone" not in token["video"]["canPublishSources"]
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    token = claims(as_user(MEMBER).post(JOIN).json()["token"])
    assert "microphone" in token["video"]["canPublishSources"]


def test_only_hosts_ends_earlier_allowances_but_keeps_blocks(as_user, db, fakes) -> None:
    join_as(as_user, db, MEMBER)
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    row = next(r for r in db.tables["room_admissions"] if r["profile_id"] == str(MEMBER.id))
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    assert row["mic_allowed"] is True
    policy = {"micPolicy": "hosts_only"}
    assert as_user(PASTOR).put(f"{ROOM}/mic-policy", json=policy).status_code == 204
    token = claims(as_user(MEMBER).post(JOIN).json()["token"])
    assert "microphone" not in token["video"]["canPublishSources"]

    assert as_user(PASTOR).post(path, json={"allowed": False}).status_code == 204
    assert as_user(PASTOR).put(f"{ROOM}/mic-policy", json=policy).status_code == 204
    assert row["mic_allowed"] is False
