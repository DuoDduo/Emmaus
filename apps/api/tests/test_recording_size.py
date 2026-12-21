"""Live recordings are kept small so a church's storage lasts."""

from livekit import api

from app.services.recordings import egress_request, recording_content_type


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
