"""Paying for a plan with Paystack or Stripe.

The rules:
  - Prices come from plans.prices (set by Emmaus staff), never from the browser.
  - A plan changes only after the API asks the provider itself whether the payment
    went through (`confirm`), whether that is triggered by the person returning
    from the payment page or by the provider's webhook. Nothing is marked paid on
    a redirect or a webhook body alone.
  - Each webhook is stored once in billing_events; repeats are acknowledged and skipped.
    Only the fields in EVENT_FIELDS are kept: providers also send the payer's details and,
    for Paystack, a code that can charge their card again.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from supabase import AsyncClient

from app.clients.payments import CheckoutRequest, PaymentError, PaymentProvider
from app.core.errors import AppError, not_found
from app.schemas.billing import (
    BillingSummary,
    CheckoutCreate,
    CheckoutResult,
    CheckoutStarted,
    Plan,
    Usage,
)
from app.schemas.common import AuthUser
from app.services import audit, entitlements

PERIOD = timedelta(days=31)
EVENT_FIELDS = (
    "id",
    "reference",
    "client_reference_id",
    "status",
    "payment_status",
    "amount",
    "amount_total",
    "currency",
    "subscription",
)


def _provider(providers: dict[str, PaymentProvider], name: str) -> PaymentProvider:
    provider = providers.get(name)
    if not provider:
        raise AppError(503, f"{name.title()} payments are not set up on this server")
    return provider


async def list_plans(db: AsyncClient) -> list[Plan]:
    result = await (
        db.table("plans")
        .select("id, name, description, limits, prices, is_public, sort_order")
        .eq("is_public", True)
        .order("sort_order")
        .execute()
    )
    return [Plan.model_validate({**row, "prices": row.get("prices") or {}}) for row in result.data]


async def _count(db: AsyncClient, table: str, org_id: UUID, **eq: str) -> int:
    query = db.table(table).select("*", count="exact").eq("org_id", str(org_id))
    for column, value in eq.items():
        query = query.eq(column, value)
    return (await query.limit(1).execute()).count or 0


async def summary(
    db: AsyncClient, org_id: UUID, providers: dict[str, PaymentProvider]
) -> BillingSummary:
    result = await (
        db.table("subscriptions")
        .select("plan_id, status, provider, current_period_end, plans(name)")
        .eq("org_id", str(org_id))
        .limit(1)
        .execute()
    )
    sub = result.data[0] if result.data else {"plan_id": "free", "status": "active"}
    leaders = await (
        db.table("organization_members")
        .select("profile_id", count="exact")
        .eq("org_id", str(org_id))
        .eq("status", "active")
        .in_("role", ["leader", "pastor", "admin"])
        .execute()
    )
    church = await (
        db.table("organizations").select("requested_plan").eq("id", str(org_id)).execute()
    )
    requested = church.data[0].get("requested_plan") if church.data else None
    return BillingSummary(
        requested_plan_id=requested,
        plan_id=sub["plan_id"],
        plan_name=(sub.get("plans") or {}).get("name") or sub["plan_id"].title(),
        status=sub.get("status") or "active",
        provider=sub.get("provider"),
        current_period_end=sub.get("current_period_end"),
        lapsed=entitlements.is_lapsed(sub, datetime.now(UTC)),
        limits=await entitlements.plan_limits(db, org_id),
        usage=Usage(
            members=await _count(db, "organization_members", org_id, status="active"),
            leaders=leaders.count or 0,
            campuses=await _count(db, "campuses", org_id),
        ),
        providers=sorted(providers),
    )


async def start_checkout(
    db: AsyncClient,
    providers: dict[str, PaymentProvider],
    org: dict[str, Any],
    user: AuthUser,
    data: CheckoutCreate,
    web_origin: str,
) -> CheckoutStarted:
    provider = _provider(providers, data.provider)
    found = await db.table("plans").select("*").eq("id", data.plan_id).limit(1).execute()
    plan = found.data[0] if found.data else None
    if not plan or not plan.get("is_public", True) or plan["id"] == "free":
        raise not_found("Plan")
    amount = ((plan.get("prices") or {}).get(data.currency) or {}).get("monthly")
    if not amount:
        raise AppError(422, f"No {data.currency} price is set for the {plan['name']} plan yet")
    if not user.email:
        raise AppError(422, "Your account needs an email address to pay")

    reference = f"emm_{uuid4().hex}"
    await (
        db.table("payment_checkouts")
        .insert(
            {
                "org_id": str(org["id"]),
                "plan_id": plan["id"],
                "provider": data.provider,
                "reference": reference,
                "amount_minor": int(amount),
                "currency": data.currency,
                "status": "pending",
                "created_by": str(user.id),
            }
        )
        .execute()
    )
    page = f"{web_origin}/c/{org['slug']}/admin/billing"
    request = CheckoutRequest(
        reference=reference,
        org_id=str(org["id"]),
        plan_id=plan["id"],
        email=user.email,
        amount_minor=int(amount),
        currency=data.currency,
        success_url=f"{page}?reference={reference}",
        cancel_url=f"{page}?cancelled=1",
    )
    try:
        started = await provider.start_checkout(request)
    except PaymentError as exc:
        await _set_checkout(db, reference, {"status": "failed"})
        raise AppError(exc.status, exc.message) from exc
    await _set_checkout(db, reference, {"provider_ref": started.provider_ref})
    await audit.record(
        db,
        org_id=org["id"],
        actor_id=user.id,
        action="billing.checkout_started",
        target_type="plan",
        target_id=plan["id"],
        metadata={"provider": data.provider, "amount_minor": amount, "currency": data.currency},
    )
    return CheckoutStarted(reference=reference, url=started.url)


async def _set_checkout(db: AsyncClient, reference: str, changes: dict[str, Any]) -> None:
    await db.table("payment_checkouts").update(changes).eq("reference", reference).execute()


async def _checkout(db: AsyncClient, reference: str, org_id: UUID | None) -> dict[str, Any]:
    query = db.table("payment_checkouts").select("*").eq("reference", reference)
    if org_id:
        query = query.eq("org_id", str(org_id))
    result = await query.limit(1).execute()
    if not result.data:
        raise not_found("Payment")
    return result.data[0]


async def confirm(
    db: AsyncClient,
    providers: dict[str, PaymentProvider],
    reference: str,
    org_id: UUID | None = None,
    actor_id: UUID | None = None,
) -> CheckoutResult:
    """Asks the provider whether this payment went through, and only then changes the plan."""
    row = await _checkout(db, reference, org_id)
    if row["status"] != "pending":
        return CheckoutResult(reference=reference, status=row["status"], plan_id=row["plan_id"])
    provider = _provider(providers, row["provider"])
    try:
        check = await provider.verify(row.get("provider_ref") or reference)
    except PaymentError as exc:
        raise AppError(exc.status, exc.message) from exc
    if not check.paid:
        return CheckoutResult(reference=reference, status="pending", plan_id=row["plan_id"])
    if check.currency.upper() != row["currency"] or check.amount_minor < row["amount_minor"]:
        await _set_checkout(db, reference, {"status": "failed"})
        await audit.record(
            db,
            org_id=row["org_id"],
            actor_id=actor_id,
            action="billing.amount_mismatch",
            target_type="payment",
            target_id=reference,
            metadata={
                "expected": f"{row['amount_minor']} {row['currency']}",
                "received": f"{check.amount_minor} {check.currency}",
            },
        )
        raise AppError(409, "The payment did not match the plan's price. Contact Emmaus support.")

    now = datetime.now(UTC)
    await (
        db.table("subscriptions")
        .upsert(
            {
                "org_id": row["org_id"],
                "plan_id": row["plan_id"],
                "status": "active",
                "provider": row["provider"],
                "provider_customer_id": check.customer_id,
                "provider_subscription_id": check.subscription_id,
                "current_period_end": (now + PERIOD).isoformat(),
                "cancel_at_period_end": False,
                "updated_at": now.isoformat(),
            },
            on_conflict="org_id",
        )
        .execute()
    )
    await _set_checkout(db, reference, {"status": "paid", "paid_at": now.isoformat()})
    await audit.record(
        db,
        org_id=row["org_id"],
        actor_id=actor_id,
        action="billing.plan_changed",
        target_type="plan",
        target_id=row["plan_id"],
        metadata={
            "provider": row["provider"],
            "amount_minor": check.amount_minor,
            "currency": check.currency.upper(),
            "reference": reference,
        },
    )
    return CheckoutResult(reference=reference, status="paid", plan_id=row["plan_id"])


def _reference(data: dict[str, Any]) -> str | None:
    """Our reference in a webhook: Paystack `reference`, Stripe `client_reference_id`."""
    metadata = data.get("metadata") or {}
    value = data.get("reference") or data.get("client_reference_id") or metadata.get("reference")
    return str(value) if value else None


def _invoice_subscription(invoice: dict[str, Any]) -> str | None:
    """The subscription a Stripe invoice is for. API versions from 2025-03-31 moved it from
    `subscription` to `parent.subscription_details.subscription`."""
    details = (invoice.get("parent") or {}).get("subscription_details") or {}
    return invoice.get("subscription") or details.get("subscription")


async def _set_subscription_by_provider_id(
    db: AsyncClient, subscription_id: str | None, changes: dict[str, Any]
) -> None:
    if not subscription_id:
        return
    await (
        db.table("subscriptions")
        .update({**changes, "updated_at": datetime.now(UTC).isoformat()})
        .eq("provider_subscription_id", subscription_id)
        .execute()
    )


async def handle_webhook(
    db: AsyncClient,
    providers: dict[str, PaymentProvider],
    name: str,
    body: bytes,
    headers: dict[str, str],
) -> dict[str, bool]:
    provider = _provider(providers, name)
    try:
        event = provider.parse_webhook(body, headers)
    except PaymentError as exc:
        raise AppError(exc.status, exc.message) from exc
    if not event.event_id:
        raise AppError(400, "The webhook has no event id")

    seen = await (
        db.table("billing_events")
        .select("id, processed_at")
        .eq("provider", name)
        .eq("provider_event_id", event.event_id)
        .limit(1)
        .execute()
    )
    if seen.data and seen.data[0].get("processed_at"):
        return {"received": True, "duplicate": True}
    if not seen.data:
        await (
            db.table("billing_events")
            .upsert(
                {
                    "provider": name,
                    "provider_event_id": event.event_id,
                    "type": event.type,
                    "payload": {k: event.data[k] for k in EVENT_FIELDS if k in event.data},
                    "processed_at": None,
                },
                on_conflict="provider,provider_event_id",
                ignore_duplicates=True,
            )
            .execute()
        )

    org_id = await _process(db, providers, name, event.type, event.data)
    await (
        db.table("billing_events")
        .update({"processed_at": datetime.now(UTC).isoformat(), "org_id": org_id})
        .eq("provider", name)
        .eq("provider_event_id", event.event_id)
        .execute()
    )
    return {"received": True, "duplicate": False}


async def _process(
    db: AsyncClient,
    providers: dict[str, PaymentProvider],
    name: str,
    kind: str,
    data: dict[str, Any],
) -> str | None:
    """Acts on the events we use. Event names are the providers' documented ones."""
    if kind in ("charge.success", "checkout.session.completed"):
        reference = _reference(data)
        if not reference:
            return None
        try:
            row = await _checkout(db, reference, None)
        except AppError:
            return None  # not one of our payments
        try:
            await confirm(db, providers, reference)
        except AppError as exc:
            if exc.status_code != 409:
                raise
        return str(row["org_id"])
    if name == "stripe" and kind == "customer.subscription.deleted":
        await _set_subscription_by_provider_id(db, data.get("id"), {"status": "cancelled"})
    elif name == "stripe" and kind == "invoice.payment_failed":
        await _set_subscription_by_provider_id(
            db, _invoice_subscription(data), {"status": "past_due"}
        )
    elif name == "stripe" and kind == "invoice.paid":
        end = datetime.now(UTC) + PERIOD
        lines = (data.get("lines") or {}).get("data") or []
        period_end = ((lines[0] if lines else {}).get("period") or {}).get("end")
        if isinstance(period_end, int):
            end = datetime.fromtimestamp(period_end, UTC)
        await _set_subscription_by_provider_id(
            db,
            _invoice_subscription(data),
            {"status": "active", "current_period_end": end.isoformat()},
        )
    return None
