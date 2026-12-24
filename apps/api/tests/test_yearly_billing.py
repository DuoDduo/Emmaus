"""Paying by the year, renewing early, changing plan without paying twice, stopping
renewal, and the email before a plan runs out."""

import asyncio
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs

import httpx
import pytest

from app.clients import payments
from app.clients.payments import CheckoutRequest, PaymentCheck, PaymentError, WebhookEvent
from app.services import billing, entitlements, plan_notices
from tests.test_billing import BASE, grace_plan, plans, post_webhook  # noqa: F401
from tests.test_tenancy import ADMIN, GRACE, OWNER

PRICES = {"NGN": {"monthly": 1500000, "yearly": 15000000}}


@pytest.fixture
def shop(plans, as_user, fakes):  # noqa: F811
    """Growth and Church, each with a monthly and a yearly price."""
    growth = plans.tables["plans"][1]
    growth["prices"] = PRICES
    plans.tables["plans"].append({**growth, "id": "church", "name": "Church", "sort_order": 2})
    return plans


def sub_of(db) -> dict:
    return next(s for s in db.tables["subscriptions"] if s["org_id"] == GRACE)


def checkout(as_user, provider="paystack", period="monthly", plan="growth"):
    body = {"planId": plan, "provider": provider, "currency": "NGN", "period": period}
    return as_user(OWNER).post(f"{BASE}/checkout", json=body)


def pay(as_user, fakes, provider="paystack", period="monthly", plan="growth", sub_id=None):
    reference = checkout(as_user, provider, period, plan).json()["reference"]
    fakes["payments"][provider].paid[reference] = PaymentCheck(
        paid=True, amount_minor=PRICES["NGN"][period], currency="NGN", subscription_id=sub_id
    )
    result = as_user(OWNER).post(f"{BASE}/checkout/{reference}/confirm")
    return reference, result


def days_left(db) -> int:
    end = datetime.fromisoformat(sub_of(db)["current_period_end"])
    return round((end - datetime.now(UTC)).total_seconds() / 86400)


def test_a_year_costs_the_yearly_price_and_lasts_a_year(as_user, shop, fakes) -> None:
    _, result = pay(as_user, fakes, period="yearly")
    assert result.json()["status"] == "paid"
    sent = fakes["payments"]["paystack"].checkouts[0]
    assert (sent.amount_minor, sent.period, sent.plan_name) == (15000000, "yearly", "Growth")
    assert days_left(shop) == 366
    summary = as_user(ADMIN).get(BASE).json()
    assert summary["billingPeriod"] == "yearly" and summary["renews"] is None


def test_paying_the_monthly_price_does_not_buy_a_year(as_user, shop, fakes) -> None:
    reference = checkout(as_user, period="yearly").json()["reference"]
    fakes["payments"]["paystack"].paid[reference] = PaymentCheck(
        paid=True, amount_minor=1500000, currency="NGN"
    )
    assert as_user(OWNER).post(f"{BASE}/checkout/{reference}/confirm").status_code == 409
    assert grace_plan(shop) == "free"


def test_a_period_without_a_price_is_refused(as_user, shop) -> None:
    shop.tables["plans"][1]["prices"] = {"NGN": {"monthly": 1500000}}
    assert checkout(as_user, period="yearly").status_code == 422
    assert checkout(as_user, period="weekly").status_code == 422


def test_renewing_early_adds_to_the_time_left(as_user, shop, fakes) -> None:
    pay(as_user, fakes)
    pay(as_user, fakes)
    assert days_left(shop) == 62
    pay(as_user, fakes, plan="church")  # another plan starts today
    assert grace_plan(shop) == "church" and days_left(shop) == 31


def test_the_browser_and_the_webhook_together_count_once(as_user, shop, fakes) -> None:
    reference, _ = pay(as_user, fakes)
    row = next(c for c in shop.tables["payment_checkouts"] if c["reference"] == reference)
    now = datetime.now(UTC)
    assert asyncio.run(billing._claim_payment(shop, reference, now)) is False
    row["status"] = "pending"
    assert asyncio.run(billing._claim_payment(shop, reference, now)) is True


def test_changing_plan_ends_the_old_stripe_subscription(as_user, shop, fakes) -> None:
    stripe = fakes["payments"]["stripe"]
    pay(as_user, fakes, "stripe", sub_id="sub_old")
    assert stripe.ended == []
    pay(as_user, fakes, "stripe", plan="church", sub_id="sub_new")
    assert stripe.ended == ["sub_old"]
    pay(as_user, fakes, "paystack")  # moving to Paystack stops Stripe as well
    assert stripe.ended == ["sub_old", "sub_new"]
    # Stripe's late message about the old one does not touch the new plan.
    stripe.events["sig"] = WebhookEvent("evt", "customer.subscription.deleted", {"id": "sub_new"})
    post_webhook(as_user, "stripe", "sig")
    assert sub_of(shop)["status"] == "active"


def test_nothing_changes_if_the_old_subscription_cannot_be_ended(as_user, shop, fakes) -> None:
    pay(as_user, fakes, "stripe", sub_id="sub_old")
    fakes["payments"]["stripe"].broken = True
    reference, result = pay(as_user, fakes, plan="church")
    assert result.status_code == 502 and grace_plan(shop) == "growth"
    fakes["payments"]["stripe"].broken = False  # the provider's next webhook finishes it
    assert as_user(OWNER).post(f"{BASE}/checkout/{reference}/confirm").json()["status"] == "paid"
    assert grace_plan(shop) == "church"


def test_owners_can_stop_and_restart_stripe_renewal(as_user, shop, fakes) -> None:
    pay(as_user, fakes, "stripe", sub_id="sub_1")
    assert as_user(ADMIN).get(BASE).json()["renews"] is True
    assert as_user(ADMIN).put(f"{BASE}/renewal", json={"renew": False}).status_code == 403
    stopped = as_user(OWNER).put(f"{BASE}/renewal", json={"renew": False}).json()
    assert stopped["renews"] is False and stopped["planId"] == "growth"
    assert fakes["payments"]["stripe"].renewals == [("sub_1", False)]
    assert as_user(OWNER).put(f"{BASE}/renewal", json={"renew": True}).json()["renews"] is True


def test_paystack_plans_have_no_renewal_to_stop(as_user, shop, fakes) -> None:
    pay(as_user, fakes)
    assert as_user(OWNER).put(f"{BASE}/renewal", json={"renew": False}).status_code == 409


def test_renewal_stopped_in_stripes_dashboard_shows_here(as_user, shop, fakes) -> None:
    pay(as_user, fakes, "stripe", sub_id="sub_1")
    data = {"id": "sub_1", "cancel_at_period_end": True}
    fakes["payments"]["stripe"].events["sig"] = WebhookEvent(
        "evt", "customer.subscription.updated", data
    )
    post_webhook(as_user, "stripe", "sig")
    assert as_user(ADMIN).get(BASE).json()["renews"] is False


def test_closing_a_church_stops_its_payments(as_user, shop, fakes) -> None:
    pay(as_user, fakes, "stripe", sub_id="sub_1")
    name = next(o for o in shop.tables["organizations"] if o["id"] == GRACE)["name"]
    fakes["payments"]["stripe"].broken = True
    assert as_user(OWNER).post("/orgs/grace/close", json={"confirmName": name}).status_code == 502
    fakes["payments"]["stripe"].broken = False
    assert as_user(OWNER).post("/orgs/grace/close", json={"confirmName": name}).status_code == 204
    assert fakes["payments"]["stripe"].renewals == [("sub_1", False)]


def test_owners_hear_before_a_paystack_plan_ends(as_user, shop, fakes) -> None:
    pay(as_user, fakes)
    owner = next(p for p in shop.tables["profiles"] if str(p["id"]) == str(OWNER.id))
    owner["email"] = "owner@example.com"
    shop.tables["email_outbox"] = []

    def run(days: float) -> int:
        sub_of(shop)["current_period_end"] = (datetime.now(UTC) + timedelta(days=days)).isoformat()
        asyncio.run(plan_notices.send_due(shop, "https://emmaus.example"))
        return len(shop.tables["email_outbox"])

    assert run(20) == 0
    assert run(4.5) == 1 and run(4.5) == 1  # once, however often the job runs
    email = shop.tables["email_outbox"][0]
    assert email["to_email"] == "owner@example.com" and "Growth plan ends" in email["subject"]
    assert "https://emmaus.example/c/grace/admin/billing" in email["text_body"]
    sub_of(shop)["provider"] = "stripe"
    shop.tables["email_outbox"] = []
    assert run(0.5) == 0  # Stripe charges again by itself


@pytest.mark.parametrize(
    ("status", "ended_days_ago", "kept"),
    [
        ("active", 10, True),  # not renewed
        ("past_due", 1, True),  # the card failed today
        ("cancelled", 29, True),
        ("cancelled", 31, False),
    ],
)
def test_recordings_outlive_a_lapsed_plan_by_30_days(shop, status, ended_days_ago, kept) -> None:
    shop.tables["plans"][0]["limits"]["recording_retention_days"] = 7
    ended = (datetime.now(UTC) - timedelta(days=ended_days_ago)).isoformat()
    sub_of(shop).update(
        plan_id="growth", status=status, current_period_end=ended, updated_at=ended
    )
    days = asyncio.run(entitlements.media_keep_days(shop, GRACE))
    assert days is None if kept else days == 7


def test_a_failed_card_gets_a_few_days_before_the_plan_stops(as_user, shop) -> None:
    now = datetime.now(UTC)
    sub_of(shop).update(plan_id="growth", status="past_due", current_period_end=now.isoformat())
    assert as_user(ADMIN).get(BASE).json()["lapsed"] is False
    sub_of(shop)["current_period_end"] = (now - timedelta(days=4)).isoformat()
    assert as_user(ADMIN).get(BASE).json()["lapsed"] is True


# --- What the real Stripe client sends (no network) -------------------------------------


def request(period: str) -> CheckoutRequest:
    return CheckoutRequest(
        reference="emm_1",
        org_id="o1",
        plan_id="growth",
        plan_name="Growth",
        period=period,
        email="owner@example.com",
        amount_minor=35000000,
        currency="NGN",
        success_url="https://e.example/ok",
        cancel_url="https://e.example/no",
    )


@pytest.fixture
def wire(monkeypatch):
    """Records each HTTP request and answers with `answer`."""
    seen: list[httpx.Request] = []
    box = {"answer": httpx.Response(200, json={"id": "cs_1", "url": "https://pay"}), "seen": seen}

    def handler(sent: httpx.Request) -> httpx.Response:
        seen.append(sent)
        return box["answer"]

    real = httpx.AsyncClient
    monkeypatch.setattr(
        payments.httpx,
        "AsyncClient",
        lambda **kwargs: real(transport=httpx.MockTransport(handler), **kwargs),
    )
    return box


@pytest.mark.parametrize(("period", "interval"), [("monthly", "month"), ("yearly", "year")])
def test_stripe_is_sent_our_own_price(wire, period, interval) -> None:
    asyncio.run(payments.Stripe("sk", "whsec").start_checkout(request(period)))
    form = parse_qs(wire["seen"][0].content.decode())
    price = "line_items[0][price_data]"
    assert form["mode"] == ["subscription"]
    assert form[f"{price}[unit_amount]"] == ["35000000"] and form[f"{price}[currency]"] == ["ngn"]
    assert form[f"{price}[recurring][interval]"] == [interval]
    assert form[f"{price}[product_data][name]"] == ["Emmaus Growth"]


def test_ending_a_stripe_subscription_that_is_already_gone_is_fine(wire) -> None:
    stripe = payments.Stripe("sk", "whsec")
    wire["answer"] = httpx.Response(404, json={"error": {"code": "resource_missing"}})
    asyncio.run(stripe.end_subscription("sub_1"))
    assert wire["seen"][0].method == "DELETE"
    assert wire["seen"][0].url.path == "/v1/subscriptions/sub_1"
    wire["answer"] = httpx.Response(500, json={})
    with pytest.raises(PaymentError):
        asyncio.run(stripe.end_subscription("sub_1"))


def test_stopping_stripe_renewal_keeps_the_paid_time(wire) -> None:
    asyncio.run(payments.Stripe("sk", "whsec").set_renewal("sub_1", renew=False))
    assert wire["seen"][0].content == b"cancel_at_period_end=true"
