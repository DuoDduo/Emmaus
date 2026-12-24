"""Billing: prices from the database, owner-only checkout, server-side verification
before any plan change, idempotent signed webhooks, lapsed plans and limits."""

from datetime import UTC, datetime, timedelta

import pytest

from app.clients.payments import PaymentCheck, WebhookEvent
from tests.test_tenancy import ADMIN, GRACE, HOPE, HOPE_MEMBER, MEMBER, OWNER

BASE = "/orgs/grace/billing"
GROWTH = {"NGN": {"monthly": 1500000}, "USD": {"monthly": 2000}}


@pytest.fixture
def plans(db):
    db.tables["plans"] = [
        {
            "id": "free",
            "name": "Free",
            "is_public": True,
            "sort_order": 0,
            "limits": {"members": 50, "leaders": 3, "campuses": 1},
            "prices": {},
        },
        {
            "id": "growth",
            "name": "Growth",
            "is_public": True,
            "sort_order": 1,
            "limits": {"members": 300, "leaders": 15, "campuses": 3},
            "prices": GROWTH,
        },
    ]
    db.tables["subscriptions"] = [
        {"org_id": GRACE, "plan_id": "free", "status": "active", "current_period_end": None},
        {"org_id": HOPE, "plan_id": "free", "status": "active", "current_period_end": None},
    ]
    return db


def start(as_user, provider: str = "paystack", currency: str = "NGN"):
    body = {"planId": "growth", "provider": provider, "currency": currency}
    return as_user(OWNER).post(f"{BASE}/checkout", json=body)


def grace_plan(db) -> str:
    return next(s for s in db.tables["subscriptions"] if s["org_id"] == GRACE)["plan_id"]


def test_plans_are_public_with_prices(as_user, plans) -> None:
    listed = as_user(MEMBER).get("/plans").json()
    assert [p["id"] for p in listed] == ["free", "growth"]
    assert listed[1]["prices"]["NGN"]["monthly"] == 1500000


def test_owners_start_a_checkout_priced_by_the_server(as_user, plans, fakes) -> None:
    response = start(as_user)
    assert response.status_code == 200
    reference = response.json()["reference"]
    assert response.json()["url"].endswith(reference)
    sent = fakes["payments"]["paystack"].checkouts[0]
    assert sent.amount_minor == 1500000 and sent.currency == "NGN"
    assert sent.success_url.endswith(f"/c/grace/admin/billing?reference={reference}")
    row = plans.tables["payment_checkouts"][0]
    assert row["status"] == "pending" and row["org_id"] == GRACE
    assert grace_plan(plans) == "free"  # nothing changes before payment is verified


def test_only_owners_can_pay(as_user, plans, fakes) -> None:
    body = {"planId": "growth", "provider": "paystack", "currency": "NGN"}
    assert as_user(ADMIN).post(f"{BASE}/checkout", json=body).status_code == 403
    assert as_user(MEMBER).get(BASE).status_code == 403


def test_a_missing_price_or_provider_is_refused(as_user, plans, fakes) -> None:
    assert start(as_user, currency="EUR").status_code == 422
    del fakes["payments"]["stripe"]
    assert start(as_user, provider="stripe").status_code == 503


def test_the_free_plan_cannot_be_bought(as_user, plans, fakes) -> None:
    body = {"planId": "free", "provider": "paystack", "currency": "NGN"}
    assert as_user(OWNER).post(f"{BASE}/checkout", json=body).status_code == 404


def test_returning_from_the_payment_page_changes_nothing_until_verified(
    as_user, plans, fakes
) -> None:
    reference = start(as_user).json()["reference"]
    confirm = f"{BASE}/checkout/{reference}/confirm"
    assert as_user(ADMIN).post(confirm).json()["status"] == "pending"
    assert grace_plan(plans) == "free"

    fakes["payments"]["paystack"].paid[reference] = PaymentCheck(
        paid=True, amount_minor=1500000, currency="NGN", customer_id="CUS_1"
    )
    assert as_user(ADMIN).post(confirm).json()["status"] == "paid"
    assert grace_plan(plans) == "growth"
    assert plans.tables["audit_logs"][-1]["action"] == "billing.plan_changed"
    # The new plan's limits apply at once.
    summary = as_user(ADMIN).get(BASE).json()
    assert summary["planId"] == "growth" and summary["limits"]["campuses"] == 3
    assert summary["providers"] == ["paystack", "stripe"]


def test_an_underpayment_never_upgrades(as_user, plans, fakes) -> None:
    reference = start(as_user).json()["reference"]
    fakes["payments"]["paystack"].paid[reference] = PaymentCheck(
        paid=True, amount_minor=100, currency="NGN"
    )
    response = as_user(ADMIN).post(f"{BASE}/checkout/{reference}/confirm")
    assert response.status_code == 409
    assert grace_plan(plans) == "free"
    assert plans.tables["payment_checkouts"][0]["status"] == "failed"
    assert plans.tables["audit_logs"][-1]["action"] == "billing.amount_mismatch"


def test_a_church_cannot_confirm_another_churchs_payment(as_user, plans, fakes) -> None:
    reference = start(as_user).json()["reference"]
    response = as_user(HOPE_MEMBER).post(f"/orgs/hope/billing/checkout/{reference}/confirm")
    assert response.status_code == 404


def post_webhook(as_user, provider: str, signature: str):
    # Webhooks need no sign-in; any client works.
    return as_user(MEMBER).post(
        f"/webhooks/{provider}", content=b"{}", headers={"x-test-signature": signature}
    )


def test_signed_webhooks_upgrade_once_and_repeats_are_skipped(as_user, plans, fakes) -> None:
    reference = start(as_user).json()["reference"]
    paystack = fakes["payments"]["paystack"]
    paystack.events["good"] = WebhookEvent(
        event_id=f"charge.success:{reference}",
        type="charge.success",
        data={"reference": reference},
    )
    paystack.paid[reference] = PaymentCheck(paid=True, amount_minor=1500000, currency="NGN")

    assert post_webhook(as_user, "paystack", "forged").status_code == 401
    first = post_webhook(as_user, "paystack", "good")
    assert first.json() == {"received": True, "duplicate": False}
    assert grace_plan(plans) == "growth"
    assert post_webhook(as_user, "paystack", "good").json()["duplicate"] is True
    assert len(plans.tables["billing_events"]) == 1
    assert plans.tables["billing_events"][0]["org_id"] == GRACE


def test_a_webhook_alone_is_not_proof_of_payment(as_user, plans, fakes) -> None:
    reference = start(as_user).json()["reference"]
    fakes["payments"]["paystack"].events["sig"] = WebhookEvent(
        event_id="evt_1", type="charge.success", data={"reference": reference}
    )
    # The provider's own verify call still says unpaid.
    post_webhook(as_user, "paystack", "sig")
    assert grace_plan(plans) == "free"


def test_a_cancelled_stripe_subscription_falls_back_to_free_limits(as_user, plans, fakes) -> None:
    sub = next(s for s in plans.tables["subscriptions"] if s["org_id"] == GRACE)
    sub.update({"plan_id": "growth", "provider": "stripe", "provider_subscription_id": "sub_1"})
    assert as_user(ADMIN).get(BASE).json()["limits"]["campuses"] == 3
    fakes["payments"]["stripe"].events["sig"] = WebhookEvent(
        event_id="evt_9", type="customer.subscription.deleted", data={"id": "sub_1"}
    )
    post_webhook(as_user, "stripe", "sig")
    summary = as_user(ADMIN).get(BASE).json()
    assert summary["status"] == "cancelled" and summary["lapsed"] is True
    assert summary["limits"]["campuses"] == 1


@pytest.mark.parametrize(
    "invoice",
    [
        {"subscription": "sub_1"},
        {"parent": {"subscription_details": {"subscription": "sub_1"}}},  # from 2025-03-31
    ],
)
def test_stripe_renewals_and_failed_payments_reach_the_church(
    as_user, plans, fakes, invoice
) -> None:
    sub = next(s for s in plans.tables["subscriptions"] if s["org_id"] == GRACE)
    sub.update({"plan_id": "growth", "provider": "stripe", "provider_subscription_id": "sub_1"})
    events = fakes["payments"]["stripe"].events
    events["late"] = WebhookEvent(event_id="1", type="invoice.payment_failed", data=invoice)
    events["paid"] = WebhookEvent(event_id="2", type="invoice.paid", data=invoice)
    post_webhook(as_user, "stripe", "late")
    assert sub["status"] == "past_due"
    post_webhook(as_user, "stripe", "paid")
    assert sub["status"] == "active"


def test_card_details_in_a_webhook_are_not_kept(as_user, plans, fakes) -> None:
    fakes["payments"]["paystack"].events["sig"] = WebhookEvent(
        event_id="evt_1",
        type="charge.success",
        data={
            "reference": "r1",
            "amount": 5,
            "authorization": {"authorization_code": "AUTH_x", "last4": "4081"},
            "customer": {"email": "olu@example.com"},
        },
    )
    post_webhook(as_user, "paystack", "sig")
    assert plans.tables["billing_events"][0]["payload"] == {"reference": "r1", "amount": 5}


def test_a_paid_plan_lapses_after_its_period_and_grace(as_user, plans) -> None:
    sub = next(s for s in plans.tables["subscriptions"] if s["org_id"] == GRACE)
    ended = (datetime.now(UTC) - timedelta(days=10)).isoformat()
    sub.update({"plan_id": "growth", "current_period_end": ended})
    assert as_user(ADMIN).get(BASE).json()["limits"]["campuses"] == 1


def test_the_plan_limits_leaders(as_user, plans) -> None:
    plans.tables["plans"][0]["limits"]["leaders"] = 2  # admin and pastor already count
    response = as_user(OWNER).patch(f"/orgs/grace/members/{MEMBER.id}", json={"role": "leader"})
    assert response.status_code == 403 and "leaders" in response.json()["error"]["message"]


# --- The real providers' signature checks (no network) ---------------------------------


def test_paystack_signatures_are_checked() -> None:
    import hashlib
    import hmac

    from app.clients.payments import PaymentError, Paystack

    body = b'{"event": "charge.success", "data": {"id": 42, "reference": "emm_1"}}'
    good = hmac.new(b"sk_test", body, hashlib.sha512).hexdigest()
    event = Paystack("sk_test").parse_webhook(body, {"x-paystack-signature": good})
    assert event.event_id == "charge.success:42" and event.data["reference"] == "emm_1"
    with pytest.raises(PaymentError):
        Paystack("sk_test").parse_webhook(body, {"x-paystack-signature": "0" * 128})


def test_stripe_signatures_are_checked_and_expire() -> None:
    import hashlib
    import hmac

    from app.clients.payments import PaymentError, verify_stripe_signature

    body = b'{"id": "evt_1"}'
    stamp = 1_800_000_000
    digest = hmac.new(b"whsec", f"{stamp}.".encode() + body, hashlib.sha256).hexdigest()
    header = f"t={stamp},v1={digest}"
    verify_stripe_signature(body, header, "whsec", now=stamp + 10)
    with pytest.raises(PaymentError):
        verify_stripe_signature(body, header, "whsec", now=stamp + 3600)
    with pytest.raises(PaymentError):
        verify_stripe_signature(b'{"id": "evt_2"}', header, "whsec", now=stamp)
