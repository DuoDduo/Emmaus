"""Campuses, groups and attendance: who may change what, plan limits, LiveKit
participant events, manual marking with audit, reports, and cross-church isolation."""

import asyncio
from datetime import UTC, datetime, timedelta

from app.services import attendance
from tests.test_tenancy import (
    ADMIN,
    GRACE,
    GROUP_HOPE,
    HOPE,
    HOPE_MEMBER,
    MEMBER,
    OUTSIDER,
    PASTOR,
    SESSION_GRACE,
    SESSION_HOPE,
)

BASE = "/orgs/grace"


# --- Campuses ----------------------------------------------------------------------------


def test_admins_manage_campuses_and_members_see_them(as_user, db) -> None:
    created = as_user(ADMIN).post(f"{BASE}/campuses", json={"name": "Ikeja", "timezone": "UTC"})
    assert created.status_code == 201
    assert db.tables["campuses"][0]["org_id"] == GRACE
    assert [c["name"] for c in as_user(MEMBER).get(f"{BASE}/campuses").json()] == ["Ikeja"]
    campus_id = created.json()["id"]
    renamed = as_user(ADMIN).patch(f"{BASE}/campuses/{campus_id}", json={"name": "Ikeja Central"})
    assert renamed.json()["name"] == "Ikeja Central"
    assert as_user(ADMIN).delete(f"{BASE}/campuses/{campus_id}").status_code == 204
    assert db.tables["audit_logs"][-1]["action"] == "campus.deleted"


def test_pastors_cannot_add_campuses(as_user) -> None:
    assert as_user(PASTOR).post(f"{BASE}/campuses", json={"name": "Lekki"}).status_code == 403


def test_campus_names_are_unique_per_church(as_user) -> None:
    as_user(ADMIN).post(f"{BASE}/campuses", json={"name": "Lekki"})
    assert as_user(ADMIN).post(f"{BASE}/campuses", json={"name": "lekki"}).status_code == 409


def test_the_plan_limits_campuses(as_user, db) -> None:
    db.tables["plans"] = [{"id": "starter", "limits": {"campuses": 1}}]
    db.tables["subscriptions"] = [{"org_id": GRACE, "plan_id": "starter"}]
    assert as_user(ADMIN).post(f"{BASE}/campuses", json={"name": "One"}).status_code == 201
    response = as_user(ADMIN).post(f"{BASE}/campuses", json={"name": "Two"})
    assert response.status_code == 403 and "plan" in response.json()["error"]["message"]


# --- Groups --------------------------------------------------------------------------------


def test_pastors_build_groups_with_members(as_user, db) -> None:
    group = as_user(PASTOR).post(
        f"{BASE}/groups", json={"name": "Choir", "kind": "ministry", "leaderId": str(PASTOR.id)}
    )
    assert group.status_code == 201
    group_id = group.json()["id"]
    added = as_user(PASTOR).post(
        f"{BASE}/groups/{group_id}/members", json={"profileId": str(MEMBER.id)}
    )
    assert added.status_code == 204
    listed = as_user(MEMBER).get(f"{BASE}/groups").json()
    choir = next(g for g in listed if g["name"] == "Choir")
    assert choir["memberCount"] == 1 and choir["kind"] == "ministry"
    members = as_user(MEMBER).get(f"{BASE}/groups/{group_id}/members").json()
    assert [m["displayName"] for m in members] == ["Cara"]
    removed = as_user(PASTOR).delete(f"{BASE}/groups/{group_id}/members/{MEMBER.id}")
    assert removed.status_code == 204
    assert db.tables["audit_logs"][-1]["action"] == "group.member_removed"


def test_members_cannot_change_groups(as_user) -> None:
    assert as_user(MEMBER).post(f"{BASE}/groups", json={"name": "Mine"}).status_code == 403


def test_group_names_are_unique_per_church(as_user) -> None:
    as_user(PASTOR).post(f"{BASE}/groups", json={"name": "Ushers"})
    assert as_user(PASTOR).post(f"{BASE}/groups", json={"name": "USHERS"}).status_code == 409
    # Another church may use the same name.
    assert (
        as_user(HOPE_MEMBER).post("/orgs/hope/groups", json={"name": "Ushers"}).status_code == 201
    )


def test_groups_cannot_reach_into_another_church(as_user) -> None:
    pastor = as_user(PASTOR)
    assert pastor.get(f"{BASE}/groups/{GROUP_HOPE}/members").status_code == 404
    assert pastor.patch(f"{BASE}/groups/{GROUP_HOPE}", json={"name": "Taken"}).status_code == 404
    assert pastor.delete(f"{BASE}/groups/{GROUP_HOPE}").status_code == 404
    # A leader or member from another church cannot be attached.
    foreign_leader = {"name": "Mixed", "leaderId": str(HOPE_MEMBER.id)}
    assert pastor.post(f"{BASE}/groups", json=foreign_leader).status_code == 404
    assert as_user(OUTSIDER).get(f"{BASE}/groups").status_code == 403


# --- Attendance ----------------------------------------------------------------------------


def test_livekit_join_and_leave_record_attendance(db) -> None:
    start = datetime.now(UTC)
    assert asyncio.run(attendance.record_join(db, "room_5a00", str(MEMBER.id), start))
    later = start + timedelta(minutes=45)
    assert asyncio.run(attendance.record_leave(db, "room_5a00", str(MEMBER.id), later))
    row = db.tables["attendance"][0]
    assert row["org_id"] == GRACE and row["source"] == "live"
    assert row["duration_seconds"] == 45 * 60


def test_unknown_rooms_and_non_people_are_ignored(db) -> None:
    now = datetime.now(UTC)
    assert not asyncio.run(attendance.record_join(db, "room_nope", str(MEMBER.id), now))
    assert not asyncio.run(attendance.record_join(db, "room_5a00", "EG_recorder", now))
    assert db.tables.get("attendance", []) == []


def test_leaders_mark_people_present_by_hand(as_user, db) -> None:
    path = f"{BASE}/sessions/{SESSION_GRACE}/attendance"
    body = {"profileId": str(MEMBER.id), "note": "In the hall"}
    assert as_user(PASTOR).post(path, json=body).status_code == 204
    assert as_user(PASTOR).post(path, json=body).status_code == 409
    records = as_user(PASTOR).get(path).json()["present"]
    assert records[0]["source"] == "manual" and records[0]["note"] == "In the hall"
    assert db.tables["attendance"][0]["marked_by"] == str(PASTOR.id)
    assert db.tables["audit_logs"][-1]["action"] == "attendance.marked"
    assert as_user(PASTOR).delete(f"{path}/{MEMBER.id}").status_code == 204
    assert as_user(PASTOR).get(path).json()["present"] == []


def test_members_cannot_take_attendance(as_user) -> None:
    path = f"{BASE}/sessions/{SESSION_GRACE}/attendance"
    assert as_user(MEMBER).get(path).status_code == 403
    assert as_user(MEMBER).post(path, json={"profileId": str(MEMBER.id)}).status_code == 403


def test_attendance_stays_inside_one_church(as_user) -> None:
    hope_path = f"{BASE}/sessions/{SESSION_HOPE}/attendance"
    assert as_user(PASTOR).get(hope_path).status_code == 404
    grace_path = f"{BASE}/sessions/{SESSION_GRACE}/attendance"
    outsider = {"profileId": str(HOPE_MEMBER.id)}
    assert as_user(PASTOR).post(grace_path, json=outsider).status_code == 404


def test_the_report_counts_real_rows_only(as_user, db) -> None:
    now = datetime.now(UTC)
    asyncio.run(attendance.record_join(db, "room_5a00", str(MEMBER.id), now))
    asyncio.run(attendance.record_join(db, "room_5a00", str(PASTOR.id), now))
    asyncio.run(attendance.record_join(db, "room_5b00", str(HOPE_MEMBER.id), now))
    since = (now - timedelta(days=1)).isoformat()
    until = (now + timedelta(days=3)).isoformat()
    report = (
        as_user(PASTOR)
        .get(f"{BASE}/reports/attendance", params={"since": since, "until": until})
        .json()
    )
    assert [s["attendees"] for s in report["sessions"]] == [2]
    assert report["totalAttendances"] == 2 and report["uniqueAttendees"] == 2
    assert report["activeMembers"] == 4
    assert db.tables["attendance"][2]["org_id"] == HOPE


def test_reports_are_for_pastors(as_user) -> None:
    assert as_user(MEMBER).get(f"{BASE}/reports/attendance").status_code == 403


def test_the_livekit_webhook_feeds_attendance(as_user, db, fakes, monkeypatch) -> None:
    from livekit import api

    from app.api.routes import webhooks

    joined = api.WebhookEvent(
        event="participant_joined",
        room=api.Room(name="room_5a00"),
        participant=api.ParticipantInfo(identity=str(MEMBER.id)),
        created_at=int(datetime.now(UTC).timestamp()),
    )

    class Receiver:
        def receive(self, body: str, auth: str) -> api.WebhookEvent:
            return joined

    monkeypatch.setattr(webhooks, "create_webhook_receiver", lambda settings: Receiver())
    response = as_user(MEMBER).post("/webhooks/livekit", content="{}")
    assert response.status_code == 200
    assert db.tables["attendance"][0]["profile_id"] == str(MEMBER.id)
