"""Payments. Services depend on PaymentProvider; Paystack and Stripe sit behind it.

Rules every provider follows:
- A payment counts only after the server checks it with the provider (`verify`)
  or receives a webhook whose signature checks out (`parse_webhook`). What the
  browser says after a redirect is never trusted.
- Amounts are in minor units (kobo, cents).
Tests use tests/fakes.py:FakePayments.
"""

import hashlib
import hmac
import json
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

import httpx

from app.core.config import Settings

logger = logging.getLogger("emmaus.payments")

BillingPeriod = Literal["monthly", "yearly"]
PAYSTACK_URL = "https://api.paystack.co"
STRIPE_URL = "https://api.stripe.com/v1"
STRIPE_TOLERANCE_SECONDS = 300


@dataclass(frozen=True)
class CheckoutRequest:
    reference: str
    org_id: str
    plan_id: str
    plan_name: str
    period: BillingPeriod
    email: str
    amount_minor: int
    currency: str
    success_url: str
    cancel_url: str


@dataclass(frozen=True)
class CheckoutStart:
    url: str
    provider_ref: str  # Paystack: our reference. Stripe: the Checkout Session id.


@dataclass(frozen=True)
class PaymentCheck:
    paid: bool
    amount_minor: int
    currency: str
    customer_id: str | None = None
    subscription_id: str | None = None


@dataclass(frozen=True)
class WebhookEvent:
    event_id: str
    type: str
    data: dict[str, Any] = field(default_factory=dict)


class PaymentError(Exception):
    def __init__(self, message: str, status: int = 502, answered: int = 0) -> None:
        super().__init__(message)
        self.answered = answered  # the provider's own HTTP status, if it answered
        self.message = message
        self.status = status


class PaymentProvider(Protocol):
    name: str

    async def start_checkout(self, request: CheckoutRequest) -> CheckoutStart: ...

    async def verify(self, provider_ref: str) -> PaymentCheck: ...

    async def set_renewal(self, subscription_id: str, renew: bool) -> None:
        """Turns automatic renewal on or off; the time already paid for stays."""
        ...

    async def end_subscription(self, subscription_id: str) -> None:
        """Ends it now, so a plan that was replaced is never charged again."""
        ...

    def parse_webhook(self, body: bytes, headers: dict[str, str]) -> WebhookEvent:
        """Checks the signature and returns the event; raises PaymentError(401) if forged."""
        ...


def _reason(response: httpx.Response) -> str:
    """Why a provider said no, for our log: its short code only, never the request."""
    try:
        body = response.json()
    except ValueError:
        return "no reason given"
    error = body.get("error") if isinstance(body.get("error"), dict) else body
    return str(error.get("code") or error.get("type") or "no reason given")[:100]


async def _call(method: str, url: str, **kwargs: Any) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.request(method, url, **kwargs)
    except httpx.HTTPError as exc:
        raise PaymentError("The payment provider could not be reached. Try again.") from exc
    if response.status_code >= 400:
        logger.warning(
            "Payments: %s answered %s: %s",
            httpx.URL(url).host,
            response.status_code,
            _reason(response),
        )
        raise PaymentError(
            f"The payment provider refused the request ({response.status_code})",
            answered=response.status_code,
        )
    return response.json()


class Paystack:
    name = "paystack"

    def __init__(self, secret_key: str) -> None:
        self.secret = secret_key
        self.headers = {"Authorization": f"Bearer {secret_key}"}

    async def start_checkout(self, request: CheckoutRequest) -> CheckoutStart:
        body = {
            "email": request.email,
            "amount": request.amount_minor,
            "currency": request.currency,
            "reference": request.reference,
            "callback_url": request.success_url,
            "metadata": {
                "org_id": request.org_id,
                "plan_id": request.plan_id,
                "period": request.period,
                "cancel_action": request.cancel_url,
            },
        }
        data = await _call(
            "POST", f"{PAYSTACK_URL}/transaction/initialize", json=body, headers=self.headers
        )
        url = (data.get("data") or {}).get("authorization_url")
        if not url:
            raise PaymentError("Paystack did not return a payment page")
        return CheckoutStart(url=url, provider_ref=request.reference)

    async def verify(self, provider_ref: str) -> PaymentCheck:
        data = await _call(
            "GET", f"{PAYSTACK_URL}/transaction/verify/{provider_ref}", headers=self.headers
        )
        tx = data.get("data") or {}
        return PaymentCheck(
            paid=tx.get("status") == "success",
            amount_minor=int(tx.get("amount") or 0),
            currency=str(tx.get("currency") or ""),
            customer_id=(tx.get("customer") or {}).get("customer_code"),
        )

    # A Paystack payment buys a fixed time and is never charged again by itself.
    async def set_renewal(self, subscription_id: str, renew: bool) -> None:
        raise PaymentError("Paystack plans do not renew by themselves", 409)

    async def end_subscription(self, subscription_id: str) -> None:
        return None

    def parse_webhook(self, body: bytes, headers: dict[str, str]) -> WebhookEvent:
        given = headers.get("x-paystack-signature", "")
        expected = hmac.new(self.secret.encode(), body, hashlib.sha512).hexdigest()
        if not given or not hmac.compare_digest(given, expected):
            raise PaymentError("Invalid Paystack signature", 401)
        payload = json.loads(body)
        data = payload.get("data") or {}
        kind = str(payload.get("event") or "")
        # Paystack events carry no event id; the transaction id + type is unique.
        event_id = f"{kind}:{data.get('id') or data.get('reference') or ''}"
        return WebhookEvent(event_id=event_id, type=kind, data=data)


class Stripe:
    name = "stripe"

    def __init__(self, secret_key: str, webhook_secret: str) -> None:
        self.auth = (secret_key, "")
        self.webhook_secret = webhook_secret

    async def start_checkout(self, request: CheckoutRequest) -> CheckoutStart:
        # The price comes from our own plans table, so nothing is set up twice in Stripe.
        price = "line_items[0][price_data]"
        form = {
            "mode": "subscription",
            f"{price}[currency]": request.currency.lower(),
            f"{price}[unit_amount]": str(request.amount_minor),
            f"{price}[recurring][interval]": "year" if request.period == "yearly" else "month",
            f"{price}[product_data][name]": f"Emmaus {request.plan_name}",
            "line_items[0][quantity]": "1",
            "success_url": request.success_url,
            "cancel_url": request.cancel_url,
            "client_reference_id": request.reference,
            "customer_email": request.email,
            "metadata[org_id]": request.org_id,
            "metadata[plan_id]": request.plan_id,
            "metadata[reference]": request.reference,
            "subscription_data[metadata][org_id]": request.org_id,
            "subscription_data[metadata][plan_id]": request.plan_id,
        }
        data = await _call("POST", f"{STRIPE_URL}/checkout/sessions", data=form, auth=self.auth)
        if not data.get("url"):
            raise PaymentError("Stripe did not return a payment page")
        return CheckoutStart(url=data["url"], provider_ref=str(data["id"]))

    async def verify(self, provider_ref: str) -> PaymentCheck:
        data = await _call("GET", f"{STRIPE_URL}/checkout/sessions/{provider_ref}", auth=self.auth)
        return PaymentCheck(
            paid=data.get("status") == "complete" and data.get("payment_status") == "paid",
            amount_minor=int(data.get("amount_total") or 0),
            currency=str(data.get("currency") or "").upper(),
            customer_id=data.get("customer"),
            subscription_id=data.get("subscription"),
        )

    async def set_renewal(self, subscription_id: str, renew: bool) -> None:
        form = {"cancel_at_period_end": "false" if renew else "true"}
        url = f"{STRIPE_URL}/subscriptions/{subscription_id}"
        await _call("POST", url, data=form, auth=self.auth)

    async def end_subscription(self, subscription_id: str) -> None:
        try:
            url = f"{STRIPE_URL}/subscriptions/{subscription_id}"
            await _call("DELETE", url, auth=self.auth)
        except PaymentError as exc:
            if exc.answered != 404:  # 404: it had already ended
                raise

    def parse_webhook(self, body: bytes, headers: dict[str, str]) -> WebhookEvent:
        verify_stripe_signature(body, headers.get("stripe-signature", ""), self.webhook_secret)
        payload = json.loads(body)
        return WebhookEvent(
            event_id=str(payload.get("id") or ""),
            type=str(payload.get("type") or ""),
            data=(payload.get("data") or {}).get("object") or {},
        )


def verify_stripe_signature(
    body: bytes, header: str, secret: str, now: float | None = None
) -> None:
    """Stripe-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">. Older than 5 min fails."""
    if not secret:
        raise PaymentError("Stripe webhooks are not set up (STRIPE_WEBHOOK_SECRET)", 503)
    parts = [item.split("=", 1) for item in header.split(",") if "=" in item]
    stamps = [value for key, value in parts if key == "t"]
    signatures = [value for key, value in parts if key == "v1"]
    if not stamps or not signatures or not stamps[0].isdigit():
        raise PaymentError("Invalid Stripe signature", 401)
    if abs((now or time.time()) - int(stamps[0])) > STRIPE_TOLERANCE_SECONDS:
        raise PaymentError("Stripe signature is too old", 401)
    signed = stamps[0].encode() + b"." + body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, sig) for sig in signatures):
        raise PaymentError("Invalid Stripe signature", 401)


def create_payment_providers(settings: Settings) -> dict[str, PaymentProvider]:
    """Only providers with a secret key are offered."""
    providers: dict[str, PaymentProvider] = {}
    if settings.paystack_secret_key:
        providers["paystack"] = Paystack(settings.paystack_secret_key)
    if settings.stripe_secret_key:
        providers["stripe"] = Stripe(settings.stripe_secret_key, settings.stripe_webhook_secret)
    return providers
