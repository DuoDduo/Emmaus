"""Platform admin: staff-only access, church and account suspension with audit,
health numbers from the database, and provider status without secrets."""

import asyncio
from types import SimpleNamespace

import pytest

from app.api.deps import get_current_user, get_settings
from app.core.config import Settings
from app.core.errors import AppError
from app.main import app
from app.services.platform import track_run
from tests.test_tenancy import GRACE, HOPE, MEMBER, OUTSIDER, OWNER

STAFF = OUTSIDER  # staff need not belong to any church


@pytest.fixture
def staff(as_user, db):
    db.tables["platform_admins"] = [{"profile_id": str(STAFF.id)}]
    return as_user(STAFF)


def test_only_staff_reach_the_platform_area(as_user, db) -> None:
    db.tables["platform_admins"] = []
    for path in ("/platform/churches", "/platform/users", "/platform/health"):
        assert as_user(OWNER).get(path).status_code == 403


def test_staff_see_every_church_with_member_counts(staff) -> None:
    churches = {c["slug"]: c for c in staff.get("/platform/churches").json()}
    assert set(churches) == {"grace", "hope"}
    assert churches["grace"]["members"] == 4
    assert [c["slug"] for c in staff.get("/platform/churches?q=hop").json()] == ["hope"]


def test_suspending_a_church_locks_it_and_is_audited(staff, as_user, db) -> None:
    body = {"status": "suspended", "reason": "Payment dispute"}
    response = staff.patch(f"/platform/churches/{GRACE}", json=body)
    assert response.json()["status"] == "suspended"
    assert as_user(MEMBER).get("/orgs/grace/sessions").status_code == 403
    entry = db.tables["audit_logs"][-1]
    assert entry["action"] == "platform.church_suspended" and entry["org_id"] == GRACE
    assert entry["metadata"] == {"reason": "Payment dispute"}
    # as_user switches who is signed in for every client, so sign the staff member back in.
    again = as_user(STAFF).patch(
        f"/platform/churches/{GRACE}", json={"status": "active", "reason": "Resolved"}
    )
    assert again.json()["status"] == "active"
    assert as_user(MEMBER).get("/orgs/grace/sessions").status_code == 200


def test_a_reason_is_required(staff) -> None:
    response = staff.patch(f"/platform/churches/{HOPE}", json={"status": "suspended"})
    assert response.status_code == 422


def test_suspending_an_account_needs_a_reason_and_is_audited(staff, db) -> None:
    path = f"/platform/users/{MEMBER.id}"
    assert staff.patch(path, json={"suspended": True}).status_code == 422
    done = staff.patch(path, json={"suspended": True, "reason": "Spam messages"})
    assert done.json()["suspendedAt"] and done.json()["suspendedReason"] == "Spam messages"
    assert db.tables["audit_logs"][-1]["action"] == "platform.user_suspended"
    assert db.tables["audit_logs"][-1]["org_id"] is None
    back = staff.patch(path, json={"suspended": False})
    assert back.json()["suspendedAt"] is None


def test_staff_cannot_suspend_themselves(staff) -> None:
    body = {"suspended": True, "reason": "Testing"}
    assert staff.patch(f"/platform/users/{STAFF.id}", json=body).status_code == 409


async def _async(value):
    return value


def test_suspended_accounts_are_refused_by_the_api(db) -> None:
    db.tables["profiles"][3]["suspended_at"] = "2026-12-20T00:00:00Z"
    db.auth = SimpleNamespace(get_user=lambda token: _async(SimpleNamespace(user=MEMBER)))
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(db=db)))
    with pytest.raises(AppError) as refused:
        asyncio.run(get_current_user(request, "Bearer token"))
    assert refused.value.status_code == 403


def test_users_list_finds_people_by_name_or_email(staff) -> None:
    found = staff.get("/platform/users?q=cara").json()
    assert [u["displayName"] for u in found] == ["Cara"]
    assert found[0]["churches"] == 1


async def _run_job(db) -> None:
    async with track_run(db, "tick") as run:
        run.result = {"sent": 1}


def test_health_counts_real_rows_and_job_runs(staff, db) -> None:
    db.tables["email_outbox"] = [{"status": "queued"}, {"status": "failed"}, {"status": "sent"}]
    asyncio.run(_run_job(db))
    report = staff.get("/platform/health").json()
    assert report["database"] is True
    assert report["emailsQueued"] == 1 and report["emailsFailed"] == 1
    tick = next(job for job in report["jobs"] if job["job"] == "tick")
    assert tick["ok"] is True and tick["result"] == {"sent": 1}
    never = next(job for job in report["jobs"] if job["job"] == "emails")
    assert never["lastRunAt"] is None


def test_a_failed_job_is_recorded_as_failed(db) -> None:
    async def failing() -> None:
        async with track_run(db, "emails"):
            raise RuntimeError("Brevo is down")

    with pytest.raises(RuntimeError):
        asyncio.run(failing())
    assert db.tables["job_runs"][-1]["ok"] is False
    assert db.tables["job_runs"][-1]["error"] == "Brevo is down"


def test_provider_status_never_reveals_secrets(staff) -> None:
    secret = "sk_live_do_not_show"
    settings = Settings(
        supabase_url="http://db",
        supabase_service_role_key="service",
        livekit_url="wss://lk",
        livekit_api_key="key",
        livekit_api_secret="secret",
        stripe_secret_key=secret,
        stripe_webhook_secret="whsec_x",
        brevo_api_key="xkeysib-secret",
    )
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        response = staff.get("/platform/providers")
    finally:
        app.dependency_overrides.pop(get_settings, None)
    text = response.text
    assert secret not in text and "xkeysib" not in text and "whsec" not in text
    status = {p["name"]: p["configured"] for p in response.json()}
    assert status["Stripe"] is True and status["Brevo"] is True and status["Paystack"] is False


def test_audit_logs_filter_by_action_and_page_back_in_time(staff, as_user, db) -> None:
    grace = GRACE
    db.tables["audit_logs"] = [
        {
            "id": 100 + i,
            "org_id": grace,
            "actor_id": str(OWNER.id),
            "action": "member.removed" if i % 2 else "session.created",
            "target_type": None,
            "target_id": None,
            "metadata": {},
            "created_at": f"2026-12-0{i + 1}T10:00:00+00:00",
        }
        for i in range(6)
    ]
    newest = staff.get("/platform/audit?limit=2").json()
    assert [e["id"] for e in newest] == [105, 104]
    older = staff.get("/platform/audit", params={"limit": 2, "before": newest[-1]["createdAt"]})
    assert [e["id"] for e in older.json()] == [103, 102]
    removed = staff.get("/platform/audit?action=MEMBER").json()
    assert [e["id"] for e in removed] == [105, 103, 101]

    church = as_user(OWNER).get("/orgs/grace/audit", params={"action": "session", "limit": 2})
    assert [e["id"] for e in church.json()] == [104, 102]
