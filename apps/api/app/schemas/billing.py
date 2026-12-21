"""Plans, a church's subscription, and paying for a plan."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import StringConstraints

from app.schemas.common import ApiModel

ProviderName = Literal["paystack", "stripe"]


class Plan(ApiModel):
    id: str
    name: str
    description: str | None = None
    limits: dict[str, Any]
    # e.g. {"NGN": {"monthly": 1500000}} in minor units; empty until staff set prices.
    prices: dict[str, dict[str, int]]


class Usage(ApiModel):
    members: int
    leaders: int
    campuses: int


class BillingSummary(ApiModel):
    plan_id: str
    plan_name: str
    status: str
    provider: str | None = None
    current_period_end: datetime | None = None
    lapsed: bool
    limits: dict[str, Any]
    usage: Usage
    # Payment providers switched on for this deployment (no keys, just names).
    providers: list[str]
    # The plan chosen when the church applied, offered first as the upgrade.
    requested_plan_id: str | None = None


class CheckoutCreate(ApiModel):
    plan_id: Annotated[str, StringConstraints(max_length=30)]
    provider: ProviderName
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]


class CheckoutStarted(ApiModel):
    reference: str
    url: str


class CheckoutResult(ApiModel):
    reference: str
    status: Literal["pending", "paid", "failed"]
    plan_id: str
