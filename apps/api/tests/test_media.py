"""Media library: uploads to R2 (fake), publishing, series, chapters, deleting, plan
limits, and that no church can reach another church's media."""

import pytest

from tests.test_tenancy import GRACE, HOPE, MEMBER, PASTOR, SESSION_GRACE, SESSION_HOPE

BASE = "/orgs/grace"
REC_GRACE = "8a000000-0000-0000-0000-000000000001"
REC_HOPE = "8b000000-0000-0000-0000-000000000002"
GB = 1024**3


def recording(rec_id: str, org_id: str, session_id: str | None, **extra) -> dict:
    return {
        "id": rec_id,
        "org_id": org_id,
        "session_id": session_id,
        "egress_id": None,
        "status": "ready",
        "storage_key": f"recordings/{org_id}/{rec_id}.mp4",
        "duration_seconds": 600,
        "size_bytes": 1000,
        "started_at": "2026-12-20T10:00:00Z",
        "ended_at": "2026-12-20T10:10:00Z",
        "title": None,
        "description": None,
        "speaker": None,
        "series_id": None,
        "published": True,
        "source": "live",
        "content_type": "video/mp4",
        **extra,
    }


@pytest.fixture
def media(db, fakes):
    """Grace is on a plan with recording and 1 GB of storage; each church has one item."""
    db.tables["plans"] = [{"id": "growth", "limits": {"recording": True, "storage_gb": 1}}]
    db.tables["subscriptions"] = [{"org_id": GRACE, "plan_id": "growth", "status": "active"}]
    db.tables["recordings"] = [
        recording(REC_GRACE, GRACE, SESSION_GRACE),
        recording(REC_HOPE, HOPE, SESSION_HOPE, title="Hope sermon"),
    ]
    for row in db.tables["recordings"]:
        row["sessions"] = next(s for s in db.tables["sessions"] if s["id"] == row["session_id"])
    return fakes["r2"]


def upload_body(**extra) -> dict:
    return {
        "title": "Sunday sermon",
        "fileName": "sermon 21 Dec.mp3",
        "contentType": "audio/mpeg",
        "sizeBytes": 5000,
        "speaker": "Pastor Ben",
        **extra,
    }


# --- Uploads -------------------------------------------------------------------------------


def test_leaders_upload_a_file_and_it_is_ready_only_once_it_is_in_storage(
    as_user, db, media
) -> None:
    ticket = as_user(PASTOR).post(f"{BASE}/recordings/uploads", json=upload_body())
    assert ticket.status_code == 201
    body = ticket.json()
    item_id = body["recording"]["id"]
    assert body["recording"]["status"] == "processing"
    assert body["recording"]["source"] == "upload"
    key = next(r for r in db.tables["recordings"] if r["id"] == item_id)["storage_key"]
    assert key.startswith(f"uploads/{GRACE}/") and key.endswith("sermon-21-Dec.mp3")
    assert "put_object" in body["uploadUrl"]

    early = as_user(PASTOR).post(f"{BASE}/recordings/{item_id}/complete")
    assert early.status_code == 409

    media.files[key] = 4321
    done = as_user(PASTOR).post(f"{BASE}/recordings/{item_id}/complete")
    assert done.status_code == 200
    assert done.json()["status"] == "ready" and done.json()["sizeBytes"] == 4321
    assert db.tables["audit_logs"][-1]["action"] == "media.uploaded"

    titles = [r["title"] for r in as_user(MEMBER).get(f"{BASE}/recordings").json()]
    assert "Sunday sermon" in titles


def test_members_cannot_upload(as_user, media) -> None:
    response = as_user(MEMBER).post(f"{BASE}/recordings/uploads", json=upload_body())
    assert response.status_code == 403


def test_only_playable_file_types_are_accepted(as_user, media) -> None:
    body = upload_body(contentType="application/x-msdownload", fileName="setup.exe")
    assert as_user(PASTOR).post(f"{BASE}/recordings/uploads", json=body).status_code == 422


def test_a_full_library_stops_new_live_recordings(as_user, db, media, fakes) -> None:
    next(s for s in db.tables["sessions"] if s["id"] == SESSION_GRACE)["status"] = "live"
    db.tables["recordings"][0]["size_bytes"] = GB
    refused = as_user(PASTOR).post(f"{BASE}/recordings", json={"sessionId": SESSION_GRACE})
    assert refused.status_code == 403
    assert "1 GB" in refused.json()["error"]["message"]


def test_uploads_stop_at_the_plans_storage(as_user, db, media) -> None:
    db.tables["recordings"][0]["size_bytes"] = GB - 100
    response = as_user(PASTOR).post(f"{BASE}/recordings/uploads", json=upload_body())
    assert response.status_code == 403
    assert "1 GB" in response.json()["error"]["message"]


def test_a_file_bigger_than_it_claimed_does_not_pass_the_storage_limit(as_user, db, media) -> None:
    ticket = as_user(PASTOR).post(f"{BASE}/recordings/uploads", json=upload_body(sizeBytes=1))
    item_id = ticket.json()["recording"]["id"]
    key = next(r for r in db.tables["recordings"] if r["id"] == item_id)["storage_key"]
    media.files[key] = 2 * GB
    done = as_user(PASTOR).post(f"{BASE}/recordings/{item_id}/complete")
    assert done.status_code == 403
    assert key not in media.files
    assert item_id not in [r["id"] for r in db.tables["recordings"]]


def test_a_plan_without_media_cannot_upload(as_user, db, media) -> None:
    # Recording is on every plan by default; staff can still switch it off for one.
    db.tables["subscriptions"][0]["plan_id"] = "basic"
    db.tables["plans"] = [{"id": "basic", "limits": {"recording": False, "storage_gb": 0}}]
    response = as_user(PASTOR).post(f"{BASE}/recordings/uploads", json=upload_body())
    assert response.status_code == 403
    assert "not included" in response.json()["error"]["message"]


# --- Publishing and editing ----------------------------------------------------------------


def test_live_recordings_are_titled_after_their_session(as_user, media) -> None:
    items = as_user(MEMBER).get(f"{BASE}/recordings").json()
    assert [i["title"] for i in items] == ["Grace study"]


def test_unpublished_items_are_hidden_from_members(as_user, db, media) -> None:
    changed = as_user(PASTOR).patch(
        f"{BASE}/recordings/{REC_GRACE}",
        json={"published": False, "title": "Advent study", "speaker": "Ben"},
    )
    assert changed.status_code == 200
    assert changed.json()["title"] == "Advent study" and changed.json()["published"] is False
    assert db.tables["audit_logs"][-1]["action"] == "media.updated"

    assert as_user(MEMBER).get(f"{BASE}/recordings").json() == []
    assert as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}").status_code == 404
    assert as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/playback").status_code == 404
    assert len(as_user(PASTOR).get(f"{BASE}/recordings").json()) == 1
    assert as_user(PASTOR).get(f"{BASE}/recordings/{REC_GRACE}/playback").status_code == 200


def test_members_cannot_edit_or_delete(as_user, media) -> None:
    path = f"{BASE}/recordings/{REC_GRACE}"
    assert as_user(MEMBER).patch(path, json={"title": "Mine"}).status_code == 403
    assert as_user(MEMBER).delete(path).status_code == 403


def test_deleting_removes_the_file_then_the_item(as_user, db, media) -> None:
    assert as_user(PASTOR).delete(f"{BASE}/recordings/{REC_GRACE}").status_code == 204
    assert media.deleted == [f"recordings/{GRACE}/{REC_GRACE}.mp4"]
    assert REC_GRACE not in [r["id"] for r in db.tables["recordings"]]
    assert db.tables["audit_logs"][-1]["action"] == "media.deleted"


def test_the_item_stays_when_the_file_cannot_be_deleted(as_user, db, media) -> None:
    media.fail_delete = True
    assert as_user(PASTOR).delete(f"{BASE}/recordings/{REC_GRACE}").status_code == 502
    assert REC_GRACE in [r["id"] for r in db.tables["recordings"]]


def test_a_running_recording_cannot_be_deleted(as_user, db, media) -> None:
    db.tables["recordings"][0]["status"] = "recording"
    assert as_user(PASTOR).delete(f"{BASE}/recordings/{REC_GRACE}").status_code == 409


# --- Series and chapters -------------------------------------------------------------------


def test_series_group_items_and_survive_deletion_of_the_series(as_user, db, media) -> None:
    created = as_user(PASTOR).post(f"{BASE}/series", json={"title": "Road to Emmaus"})
    assert created.status_code == 201
    series_id = created.json()["id"]
    duplicate = as_user(PASTOR).post(f"{BASE}/series", json={"title": "road to emmaus"})
    assert duplicate.status_code == 409

    as_user(PASTOR).patch(f"{BASE}/recordings/{REC_GRACE}", json={"seriesId": series_id})
    listed = as_user(MEMBER).get(f"{BASE}/series").json()
    assert listed == [
        {"id": series_id, "title": "Road to Emmaus", "description": None, "itemCount": 1}
    ]
    in_series = as_user(MEMBER).get(f"{BASE}/recordings?seriesId={series_id}").json()
    assert [i["seriesTitle"] for i in in_series] == ["Road to Emmaus"]

    assert as_user(PASTOR).delete(f"{BASE}/series/{series_id}").status_code == 204
    assert db.tables["recordings"][0]["series_id"] is None
    assert as_user(MEMBER).get(f"{BASE}/recordings").json()[0]["title"] == "Grace study"


def test_members_cannot_make_series(as_user, media) -> None:
    assert as_user(MEMBER).post(f"{BASE}/series", json={"title": "Mine"}).status_code == 403


def test_chapters_are_listed_in_time_order(as_user, media) -> None:
    path = f"{BASE}/recordings/{REC_GRACE}/chapters"
    late = as_user(PASTOR).post(path, json={"title": "Prayer", "startSeconds": 300})
    assert late.status_code == 201
    as_user(PASTOR).post(path, json={"title": "Welcome", "startSeconds": 0})
    again = as_user(PASTOR).post(path, json={"title": "Again", "startSeconds": 300})
    assert again.status_code == 409
    after_end = as_user(PASTOR).post(path, json={"title": "Late", "startSeconds": 900})
    assert after_end.status_code == 422
    assert as_user(MEMBER).post(path, json={"title": "X", "startSeconds": 5}).status_code == 403

    detail = as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}").json()
    assert [c["title"] for c in detail["chapters"]] == ["Welcome", "Prayer"]
    removed = as_user(PASTOR).delete(f"{path}/{late.json()['id']}")
    assert removed.status_code == 204


# --- Isolation -----------------------------------------------------------------------------


def test_another_churchs_media_is_not_found_through_your_church(as_user, db, media) -> None:
    path = f"{BASE}/recordings/{REC_HOPE}"
    assert as_user(PASTOR).get(path).status_code == 404
    assert as_user(PASTOR).patch(path, json={"title": "Taken"}).status_code == 404
    assert as_user(PASTOR).delete(path).status_code == 404
    assert as_user(PASTOR).get(f"{path}/playback").status_code == 404
    chapter = {"title": "Mine", "startSeconds": 1}
    assert as_user(PASTOR).post(f"{path}/chapters", json=chapter).status_code == 404
    assert media.deleted == []
    assert db.tables["recordings"][1]["title"] == "Hope sermon"


def test_another_churchs_series_cannot_be_used(as_user, db, media) -> None:
    db.tables["media_series"] = [
        {
            "id": "9b000000-0000-0000-0000-000000000002",
            "org_id": HOPE,
            "title": "Hope series",
            "description": None,
        }
    ]
    hope_series = db.tables["media_series"][0]["id"]
    response = as_user(PASTOR).patch(
        f"{BASE}/recordings/{REC_GRACE}", json={"seriesId": hope_series}
    )
    assert response.status_code == 404
    assert as_user(PASTOR).get(f"{BASE}/series").json() == []
    assert as_user(PASTOR).delete(f"{BASE}/series/{hope_series}").status_code == 404


def test_members_download_a_recording_under_its_title_and_day(as_user, db, media) -> None:
    item = next(r for r in db.tables["recordings"] if r["id"] == REC_GRACE)
    item["title"] = "Friday study: Luke 24!"
    link = as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/download")
    assert link.status_code == 200
    assert 'attachment; filename="Friday study Luke 24 2026-12-20.mp4"' in link.json()["url"]
    # Playing stays a plain link (no download prompt).
    play = as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/playback").json()["url"]
    assert "disposition" not in play


def test_hidden_items_cannot_be_downloaded_by_members(as_user, db, media) -> None:
    next(r for r in db.tables["recordings"] if r["id"] == REC_GRACE)["published"] = False
    assert as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/download").status_code == 404


def test_voice_recordings_play_and_download_as_sound(as_user, db, media) -> None:
    row = next(r for r in db.tables["recordings"] if r["id"] == REC_GRACE)
    row.update(content_type="audio/mp4", storage_key="recordings/grace/1.mp4")
    play = as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/playback").json()["url"]
    save = as_user(MEMBER).get(f"{BASE}/recordings/{REC_GRACE}/download").json()["url"]
    assert "type=audio/mp4" in play
    assert "type=audio/mp4" in save and '.m4a"' in save
