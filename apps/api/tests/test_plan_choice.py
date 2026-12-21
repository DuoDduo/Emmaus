"""Recording on every plan: the Free plan keeps library items for 7 days, then the media
job deletes them (file first). Churches pick a plan when they apply and are offered it
as their upgrade."""

import pytest

from tests.test_applications import APPLICANT, APPLICATION, STAFF, church, staff  # noqa: F401
from tests.test_media import REC_GRACE, REC_HOPE, media  # noqa: F401
from tests.test_notifications import cron  # noqa: F401
from tests.test_tenancy import GRACE, HOPE, HOPE_MEMBER, MEMBER

OLD = "2026-11-01T10:00:00Z"


@pytest.fixture
def old_items(db, media):  # noqa: F811
    """Both churches have an item from November. Grace is on Growth; Hope is on Free."""
    for row in db.tables["recordings"]:
        row["started_at"] = OLD
    media.files = {row["storage_key"]: 1000 for row in db.tables["recordings"]}
    return media


def ids(db) -> set[str]:
    return {row["id"] for row in db.tables["recordings"]}


def test_free_churches_see_when_items_will_be_deleted(as_user, old_items) -> None:
    hope = as_user(HOPE_MEMBER).get("/orgs/hope/recordings").json()
    assert hope[0]["expiresAt"].startswith("2026-11-08")
    grace = as_user(MEMBER).get("/orgs/grace/recordings").json()
    assert grace[0]["expiresAt"] is None


def test_the_media_job_deletes_only_free_items_past_7_days(
    as_user,
    db,
    old_items,
    cron,  # noqa: F811
) -> None:
    response = as_user(MEMBER).post("/jobs/media", headers=cron)
    assert response.status_code == 200
    assert response.json() == {"deleted": 1, "failed": 0}
    assert ids(db) == {REC_GRACE}
    assert old_items.deleted == [f"recordings/{HOPE}/{REC_HOPE}.mp4"]
    entry = db.tables["audit_logs"][-1]
    assert entry["action"] == "media.expired"
    assert entry["org_id"] == HOPE


def test_young_items_and_running_recordings_stay(as_user, db, old_items, cron) -> None:  # noqa: F811
    hope = next(r for r in db.tables["recordings"] if r["id"] == REC_HOPE)
    hope["status"] = "recording"
    response = as_user(MEMBER).post("/jobs/media", headers=cron)
    assert response.json() == {"deleted": 0, "failed": 0}
    hope["status"] = "ready"
    hope["started_at"] = "2099-01-01T00:00:00Z"
    response = as_user(MEMBER).post("/jobs/media", headers=cron)
    assert response.json() == {"deleted": 0, "failed": 0}
    assert ids(db) == {REC_GRACE, REC_HOPE}


def test_an_item_whose_file_cannot_be_deleted_waits_for_the_next_run(
    as_user,
    db,
    old_items,
    cron,  # noqa: F811
) -> None:
    old_items.fail_delete = True
    response = as_user(MEMBER).post("/jobs/media", headers=cron)
    assert response.json() == {"deleted": 0, "failed": 1}
    assert REC_HOPE in ids(db)
    old_items.fail_delete = False
    assert as_user(MEMBER).post("/jobs/media", headers=cron).json()["deleted"] == 1


def test_the_tick_job_also_clears_old_media(as_user, db, old_items, cron) -> None:  # noqa: F811
    response = as_user(MEMBER).post("/jobs/tick", headers=cron)
    assert response.json()["media"] == {"deleted": 1, "failed": 0}


def test_media_job_needs_the_cron_secret(as_user, db, old_items, cron) -> None:  # noqa: F811
    assert as_user(MEMBER).post("/jobs/media").status_code == 401
    assert ids(db) == {REC_GRACE, REC_HOPE}


# --- Choosing a plan when applying ------------------------------------------------------


def test_the_chosen_plan_is_kept_and_offered_after_approval(
    as_user,
    db,
    staff,  # noqa: F811
) -> None:
    response = as_user(APPLICANT).post("/orgs", json={**APPLICATION, "planId": "growth"})
    assert response.status_code == 201
    row = church(db, "calvary")
    assert row["requested_plan"] == "growth"
    assert "plan_id" not in row

    applications = as_user(STAFF).get("/platform/churches").json()
    assert next(c for c in applications if c["slug"] == "calvary")["requestedPlan"] == "growth"

    assert as_user(STAFF).post(f"/platform/churches/{row['id']}/approve").status_code == 200
    queued = [e for e in db.tables["email_outbox"] if e["kind"] == "church_approved"]
    assert "Growth plan" in queued[-1]["text_body"]

    billing = as_user(APPLICANT).get("/orgs/calvary/billing").json()
    assert billing["planId"] == "free"
    assert billing["requestedPlanId"] == "growth"


def test_applying_without_a_plan_means_free(as_user, db, staff) -> None:  # noqa: F811
    assert as_user(APPLICANT).post("/orgs", json=APPLICATION).status_code == 201
    assert church(db, "calvary")["requested_plan"] == "free"


def test_an_unknown_or_hidden_plan_is_refused(as_user, db, staff) -> None:  # noqa: F811
    response = as_user(APPLICANT).post("/orgs", json={**APPLICATION, "planId": "nope"})
    assert response.status_code == 422
    db.tables["plans"].append({"id": "partner", "name": "Partner", "is_public": False})
    response = as_user(APPLICANT).post("/orgs", json={**APPLICATION, "planId": "partner"})
    assert response.status_code == 422
    assert not [o for o in db.tables["organizations"] if o["slug"] == "calvary"]


def test_another_church_cannot_read_a_churchs_chosen_plan(as_user, db) -> None:
    for org in db.tables["organizations"]:
        org["requested_plan"] = "growth" if org["id"] == GRACE else None
    response = as_user(HOPE_MEMBER).get("/orgs/grace/billing")
    assert response.status_code == 403
