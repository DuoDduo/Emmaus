"use client";

import type { BillingPeriod, BillingSummary, PaymentProviderName, Plan } from "@emmaus/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardEyebrow, Notice, Select, useConfirm } from "@/components/ui";
import { cn } from "@/lib/cn";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useBilling, useConfirmCheckout, usePlans, useSetRenewal, useStartCheckout } from "../api";
import { currenciesOf, freeMonths, PeriodSwitch, planPrice } from "../plan-price";

const PROVIDER_LABELS: Record<PaymentProviderName, string> = {
  paystack: "Paystack",
  stripe: "Stripe",
};

/** How the API's plan status reads to people. */
const STATUS_WORDS: Record<string, string> = {
  active: "Active",
  trialing: "On trial",
  past_due: "The last payment did not go through",
  cancelled: "Ended",
  incomplete: "Payment not finished",
};

/** "500 members", "1 campus" or "unlimited leaders". */
function limit(value: number | boolean | null | undefined, one: string, many: string): string {
  if (typeof value !== "number") return `unlimited ${many}`;
  return `${value.toLocaleString()} ${value === 1 ? one : many}`;
}

/** The church's plan, what it uses, and (for owners) paying for a bigger plan. */
export function BillingScreen() {
  const query = useSearchParams();
  const reference = query.get("reference");
  const billing = useBilling();
  const plans = usePlans();
  // Chosen on the pricing page: /admin/billing?plan=growth&period=yearly
  const [period, setPeriod] = useState<BillingPeriod>(
    query.get("period") === "yearly" ? "yearly" : "monthly",
  );

  if (billing.isLoading) return <LoadingText>Loading your plan…</LoadingText>;
  if (billing.isError) return <ErrorText>{billing.error.message}</ErrorText>;
  const data = billing.data;
  if (!data) return null;
  const first = query.get("plan") ?? data.requestedPlanId;
  const currencies = currenciesOf(plans.data ?? []);
  const months = freeMonths(plans.data ?? [], currencies[0] ?? "");

  return (
    <div className="flex flex-col gap-6">
      {reference && <PaymentReturn reference={reference} />}
      {query.has("cancelled") && !reference && (
        <Notice>You left the payment page. Nothing was charged and your plan is the same.</Notice>
      )}
      {data.lapsed && (
        <Notice tone="warning" title="This plan has lapsed">
          The free plan&apos;s limits apply until it is renewed. Recordings are kept for 30 days
          after a plan ends; after that, Free keeps them for 7 days only.
        </Notice>
      )}
      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardEyebrow>Current plan</CardEyebrow>
            <p className="font-display text-h2">{data.planName}</p>
          </div>
          <p className="text-small text-text-2">
            {data.lapsed ? "Ended" : (STATUS_WORDS[data.status] ?? data.status)}
            {data.currentPeriodEnd && ` · paid until ${longDate(data.currentPeriodEnd)}`}
          </p>
        </div>
        <Renewal billing={data} />
        <ul className="grid gap-5 border-t border-line pt-5 sm:grid-cols-3">
          <Usage label="Members" used={data.usage.members} max={data.limits.members} />
          <Usage label="Leaders" used={data.usage.leaders} max={data.limits.leaders} />
          <Usage label="Campuses" used={data.usage.campuses} max={data.limits.campuses} />
        </ul>
      </Card>
      <UpgradeHint
        members={data.usage.members}
        memberLimit={data.limits.members}
        keepDays={data.lapsed ? null : data.limits.recording_retention_days}
        chosen={
          data.requestedPlanId && data.requestedPlanId !== data.planId
            ? plans.data?.find((plan) => plan.id === data.requestedPlanId)?.name
            : undefined
        }
      />
      {plans.isError && <ErrorText>{plans.error.message}</ErrorText>}
      {currencies.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title">Choose a plan</h2>
          <PeriodSwitch
            name="billing-period"
            value={period}
            onChange={setPeriod}
            note={months ? `${months} months free` : undefined}
          />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {plans.data
          ?.filter((plan) => plan.id !== "free")
          // The plan chosen on the pricing page, or when applying, comes first.
          .sort((a, b) => Number(b.id === first) - Number(a.id === first))
          .map((plan) => (
            <PlanCard key={plan.id} plan={plan} period={period} billing={data} />
          ))}
      </div>
    </div>
  );
}

function longDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { dateStyle: "long" });
}

/** Whether the plan pays for itself again, and the owner's button to stop or restart it. */
function Renewal({ billing }: { billing: BillingSummary }) {
  const { can } = useChurch();
  const confirm = useConfirm();
  const renewal = useSetRenewal();
  if (!billing.currentPeriodEnd || billing.lapsed) return null;
  const end = longDate(billing.currentPeriodEnd);

  async function stop() {
    const sure = await confirm({
      title: "Stop renewing this plan?",
      body: `You keep ${billing.planName} until ${end}. After that the church moves to Free.`,
      confirmLabel: "Stop renewing",
    });
    if (sure) renewal.mutate(false);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-small">
      <p className="text-text-2">
        {billing.renews === null
          ? `This plan does not renew by itself. Pay again before ${end} to keep it.`
          : billing.renews
            ? `Renews by itself on ${end}.`
            : `Will not renew. It ends on ${end}.`}
      </p>
      {billing.renews !== null && can("owner") && (
        <Button
          size="sm"
          variant="secondary"
          disabled={renewal.isPending}
          onClick={() => (billing.renews ? void stop() : renewal.mutate(true))}
        >
          {renewal.isPending ? "Saving…" : billing.renews ? "Stop renewing" : "Renew again"}
        </Button>
      )}
      {renewal.isError && <ErrorText>{renewal.error.message}</ErrorText>}
    </div>
  );
}

/** One limit as a figure and a bar: how much of the plan is in use. */
function Usage({
  label,
  used,
  max,
}: {
  label: string;
  used: number;
  max: number | boolean | null | undefined;
}) {
  const bounded = typeof max === "number" && max > 0;
  const share = bounded ? Math.min(used / max, 1) : 0;
  return (
    <li className="flex flex-col gap-2">
      <span className="flex items-baseline justify-between gap-2 text-small">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-text-2">
          {used} of {typeof max === "number" ? max.toLocaleString() : "unlimited"}
        </span>
      </span>
      {bounded && (
        <span
          role="meter"
          aria-label={`${label} used`}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={used}
          className="h-1.5 overflow-hidden rounded-pill bg-chip"
        >
          <span
            className={cn(
              "block h-full rounded-pill",
              share >= 1 ? "bg-error" : share >= 0.8 ? "bg-warning" : "bg-action",
            )}
            style={{ width: `${share * 100}%` }}
          />
        </span>
      )}
    </li>
  );
}

/** Why upgrade: the plan they chose, the member limit drawing near, and the keep-time. */
function UpgradeHint({
  members,
  memberLimit,
  keepDays,
  chosen,
}: {
  members: number;
  memberLimit: number | boolean | null | undefined;
  keepDays: number | boolean | null | undefined;
  chosen?: string;
}) {
  const lines: string[] = [];
  if (chosen) lines.push(`You chose ${chosen} when you applied. You can upgrade to it below.`);
  if (typeof memberLimit === "number" && members >= memberLimit * 0.8) {
    lines.push(
      members >= memberLimit
        ? `Your church has reached its ${memberLimit} members. Upgrade to add more.`
        : `Your church has ${members} of ${memberLimit} members. Upgrade before you run out.`,
    );
  }
  if (typeof keepDays === "number" && keepDays > 0) {
    lines.push(
      `Recordings are kept for ${keepDays} days on this plan, then deleted. ` +
        "Paid plans keep them until you delete them.",
    );
  }
  if (lines.length === 0) return null;
  return (
    <Notice title="Upgrade">
      <ul className="flex flex-col gap-1">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Notice>
  );
}

function PlanCard({
  plan,
  period,
  billing,
}: {
  plan: Plan;
  period: BillingPeriod;
  billing: BillingSummary;
}) {
  const { can } = useChurch();
  const checkout = useStartCheckout();
  const { providers } = billing;
  const current = plan.id === billing.planId && !billing.lapsed;
  // Stripe charges again by itself, so there is nothing to pay for early.
  const renewsItself = current && billing.renews !== null;
  const currencies = currenciesOf([plan]);
  const [currency, setCurrency] = useState(currencies[0] ?? "");
  const [provider, setProvider] = useState<PaymentProviderName | "">(providers[0] ?? "");
  const price = planPrice(plan, currency, period);

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>{plan.name}</CardEyebrow>
      {plan.description && <p className="text-small text-text-2">{plan.description}</p>}
      <p className="text-small">
        {plan.limits.members ? "Up to " : "With "}
        {limit(plan.limits.members, "member", "members")},{" "}
        {limit(plan.limits.leaders, "leader", "leaders")} and{" "}
        {limit(plan.limits.campuses, "campus", "campuses")}
        {plan.limits.recording ? ", recording included" : ""}.
      </p>
      {current && <p className="text-small font-semibold">Your current plan</p>}
      {renewsItself ? null : currencies.length === 0 ? (
        <p className="text-small text-text-2">
          This plan is priced for each church. <Link href="/contact?topic=plans">Talk to us</Link>.
        </p>
      ) : providers.length === 0 ? (
        <p className="text-small text-text-2">Online payment is not set up yet.</p>
      ) : !can("owner") ? (
        <p className="text-small text-text-2">Only the church owner can change the plan.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {price ? (
            <div>
              <p className="font-display text-h2">
                {price.amount}{" "}
                <span className="font-sans text-small text-text-2">{price.every}</span>
              </p>
              {price.perMonth && (
                <p className="text-small text-text-2">
                  About {price.perMonth} a month.
                  {price.saving && ` You save ${price.saving}.`}
                </p>
              )}
            </div>
          ) : (
            <p className="text-small text-text-2">There is no {period} price for this plan.</p>
          )}
          <div className="flex flex-wrap gap-3">
            {currencies.length > 1 && (
              <Select
                label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {currencies.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            )}
            {providers.length > 1 && (
              <Select
                label="Pay with"
                value={provider}
                onChange={(e) => setProvider(e.target.value as PaymentProviderName)}
              >
                {providers.map((name) => (
                  <option key={name} value={name}>
                    {PROVIDER_LABELS[name]}
                  </option>
                ))}
              </Select>
            )}
          </div>
          <Button
            className="self-start"
            disabled={!provider || !price || checkout.isPending}
            onClick={() =>
              provider && checkout.mutate({ planId: plan.id, provider, currency, period })
            }
          >
            {checkout.isPending
              ? "Opening payment page…"
              : `${current ? "Renew" : "Choose"} ${plan.name}`}
          </Button>
          {billing.planId !== "free" && !billing.lapsed && (
            <p className="text-small text-text-2">
              {current
                ? "With Paystack, the new time is added to what you have left."
                : `Starts today and replaces ${billing.planName}. Time left on it is not carried over.`}
            </p>
          )}
          {checkout.isError && <ErrorText>{checkout.error.message}</ErrorText>}
        </div>
      )}
    </Card>
  );
}

function PaymentReturn({ reference }: { reference: string }) {
  const result = useConfirmCheckout(reference);
  if (result.isError) return <ErrorText>{result.error.message}</ErrorText>;
  const status = result.data?.status;
  // Only the provider's answer, as the API reports it, decides what is shown.
  if (status === "paid") {
    return <Notice tone="success">Payment confirmed. Your new plan is active.</Notice>;
  }
  if (status === "failed") {
    return (
      <Notice tone="error">This payment could not be confirmed. Contact Emmaus support.</Notice>
    );
  }
  return <Notice>Checking your payment with the provider…</Notice>;
}
