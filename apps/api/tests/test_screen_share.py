"""Screen sharing: hosts can always share; members and guests only once a host lets them."""

from types import SimpleNamespace

from tests.test_mics import ROOM, claims, grace, join_as
from tests.test_tenancy import MEMBER, OWNER, PASTOR

SCREEN = 3  # TrackSource.SCREEN_SHARE
MIC = 2  # TrackSource.MICROPHONE


def _updates(fakes) -> list:
    return [c[1] for c in fakes["livekit"].calls if c[0] == "update_participant"]


def test_members_join_without_screen_sharing(as_user, db) -> None:
    sources = claims(join_as(as_user, db, MEMBER)["token"])["video"]["canPublishSources"]
    assert "screen_share" not in sources
    assert "microphone" in sources


def test_hosts_join_able_to_share(as_user, db) -> None:
    for user in (PASTOR, OWNER):
        video = claims(join_as(as_user, db, user)["token"])["video"]
        assert video.get("canPublishSources") is None


def test_a_leader_lets_a_member_share_and_stops_them(as_user, db, fakes) -> None:
    fakes["livekit"].sources = [1, MIC]  # camera and mic, no screen
    path = f"{ROOM}/participants/{MEMBER.id}/screen"
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    granted = list(_updates(fakes)[-1].permission.can_publish_sources)
    assert SCREEN in granted and MIC in granted  # their mic stays as it was
    assert db.tables["audit_logs"][-1]["action"] == "room.allowed_screen_share"

    fakes["livekit"].sources = granted
    fakes["livekit"].tracks = [SimpleNamespace(type=1, source=SCREEN, muted=False, sid="TR_s")]
    assert as_user(PASTOR).post(path, json={"allowed": False}).status_code == 204
    revoked = list(_updates(fakes)[-1].permission.can_publish_sources)
    assert SCREEN not in revoked and MIC in revoked
    mutes = [c[1] for c in fakes["livekit"].calls if c[0] == "mute"]
    assert [m.track_sid for m in mutes] == ["TR_s"]


def test_letting_someone_speak_keeps_their_screen_permission(as_user, db, fakes) -> None:
    join_as(as_user, db, MEMBER)
    grace(db)["mic_policy"] = "hosts_only"
    fakes["livekit"].sources = [1, SCREEN, 4]
    path = f"{ROOM}/participants/{MEMBER.id}/speak"
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 204
    sources = list(_updates(fakes)[-1].permission.can_publish_sources)
    assert MIC in sources and SCREEN in sources


def test_no_screen_permissions_in_a_livestream(as_user, db, fakes) -> None:
    grace(db)["kind"] = "livestream"
    path = f"{ROOM}/participants/{MEMBER.id}/screen"
    assert as_user(PASTOR).post(path, json={"allowed": True}).status_code == 409


def test_members_cannot_hand_out_screen_sharing(as_user) -> None:
    path = f"{ROOM}/participants/{MEMBER.id}/screen"
    assert as_user(MEMBER).post(path, json={"allowed": True}).status_code == 403
