"""Live recordings are kept small so a church's storage lasts."""

from livekit import api

from app.services.recordings import download_file_name, egress_request, recording_content_type


def _session(kind: str) -> dict:
    return {"kind": kind, "room_name": "room-1"}


def test_voice_sessions_record_sound_only() -> None:
    request = egress_request(_session("voice"), "k.mp4", None)
    assert request.audio_only is True
    assert request.advanced.audio_bitrate == 64
    assert recording_content_type(_session("voice")) == "audio/mp4"


def test_video_sessions_record_a_light_720p() -> None:
    for kind in ("study", "livestream"):
        request = egress_request(_session(kind), "k.mp4", None)
        assert request.audio_only is False
        assert (request.advanced.width, request.advanced.height) == (1280, 720)
        assert request.advanced.framerate == 15
        assert request.advanced.video_bitrate == 1100
        assert request.file_outputs[0].file_type == api.EncodedFileType.MP4
        assert recording_content_type(_session(kind)) == "video/mp4"


def test_voice_recordings_download_as_sound_files() -> None:
    row = {"title": "Prayer", "started_at": "2026-12-22T18:00:00Z", "storage_key": "a/b/1.mp4"}
    assert download_file_name({**row, "content_type": "audio/mp4"}) == "Prayer 2026-12-22.m4a"
    assert download_file_name({**row, "content_type": "video/mp4"}) == "Prayer 2026-12-22.mp4"
    uploaded = {**row, "storage_key": "a/b/song.mp3", "content_type": "audio/mpeg"}
    assert download_file_name(uploaded) == "Prayer 2026-12-22.mp3"
