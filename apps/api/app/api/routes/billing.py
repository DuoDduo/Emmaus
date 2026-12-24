"""Plans and paying for them.

Owners start a payment; admins can see the plan and confirm a payment. Payment
providers call the webhooks; their signatures are checked before anything is read.
"""

from fastapi import APIRouter, Request

from app.api.deps import AppSettings, Db, OrgAdmin, OrgOwner, Payments
from app.schemas.billing import (
    BillingSummary,
    CheckoutCreate,
    CheckoutResult,
    CheckoutStarted,
    Plan,
    RenewalUpdate,
)
from app.services import billing as service

router = APIRouter(tags=["Billing"])


@router.get("/plans", response_model=list[Plan])
async def list_plans(db: Db):
    """Public: the plans and their prices (empty until Emmaus staff set them)."""
    return await service.list_plans(db)


@router.get("/orgs/{org_slug}/billing", response_model=BillingSummary)
async def billing_summary(ctx: OrgAdmin, db: Db, payments: Payments):
    return await service.summary(db, ctx.org_id, payments)


@router.post("/orgs/{org_slug}/billing/checkout", response_model=CheckoutStarted)
async def start_checkout(
    body: CheckoutCreate, ctx: OrgOwner, db: Db, payments: Payments, settings: AppSettings
):
    """Returns the provider's payment page. Nothing changes until the payment is verified."""
    return await service.start_checkout(db, payments, ctx.org, ctx.user, body, settings.web_origin)


@router.post(
    "/orgs/{org_slug}/billing/checkout/{reference}/confirm", response_model=CheckoutResult
)
async def confirm_checkout(reference: str, ctx: OrgAdmin, db: Db, payments: Payments):
    """Asks the provider whether the payment went through (server to server)."""
    return await service.confirm(db, payments, reference, ctx.org_id, ctx.user.id)


@router.put("/orgs/{org_slug}/billing/renewal", response_model=BillingSummary)
async def set_renewal(body: RenewalUpdate, ctx: OrgOwner, db: Db, payments: Payments):
    """Owner: stop or restart automatic renewal. The time already paid for stays."""
    return await service.set_renewal(db, payments, ctx.org_id, ctx.user.id, body.renew)


async def _webhook(name: str, request: Request, db: Db, payments: Payments) -> dict[str, bool]:
    body = await request.body()
    headers = {key.lower(): value for key, value in request.headers.items()}
    return await service.handle_webhook(db, payments, name, body, headers)


@router.post("/webhooks/paystack")
async def paystack_webhook(request: Request, db: Db, payments: Payments) -> dict[str, bool]:
    """Signed with x-paystack-signature (HMAC-SHA512 of the body with the secret key)."""
    return await _webhook("paystack", request, db, payments)


@router.post("/webhooks/stripe")
async def stripe_webhook(request: Request, db: Db, payments: Payments) -> dict[str, bool]:
    """Signed with Stripe-Signature (STRIPE_WEBHOOK_SECRET)."""
    return await _webhook("stripe", request, db, payments)
