"use client";

import type { PaymentProviderName, Plan } from "@emmaus/shared";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardEyebrow, Notice, Select } from "@/components/ui";
import { cn } from "@/lib/cn";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useBilling, useConfirmCheckout, usePlans, useStartCheckout } from "../api";

const PROVIDER_LABELS: Record<PaymentProviderName, string> = {
  paystack: "Paystack",
  stripe: "Stripe",
};

function money(minor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}

function limit(value: number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "unlimited";
  return String(value);
}

/** The church's plan, what it uses, and (for owners) paying for a bigger plan. */
export function BillingScreen() {
  const reference = useSearchParams().get("reference");
  const billing = useBilling();
  const plans = usePlans();

  if (billing.isLoading) return <LoadingText>Loading your plan…</LoadingText>;
  if (billing.isError) return <ErrorText>{billing.error.message}</ErrorText>;
  const data = billing.data;
  if (!data) return null;

  return (
    <div className="flex flex-col gap-6">
      {reference && <PaymentReturn reference={reference} />}
      {data.lapsed && (
        <Notice tone="warning" title="This plan has lapsed">
          The free plan&apos;s limits apply until it is renewed.
        </Notice>
      )}
      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardEyebrow>Current plan</CardEyebrow>
            <p className="font-display text-h2">{data.planName}</p>
          </div>
          <p className="text-small text-text-2">
            Status: {data.status}
            {data.currentPeriodEnd &&
              ` · paid until ${new Date(data.currentPeriodEnd).toLocaleDateString()}`}
          </p>
        </div>
        <ul className="grid gap-5 border-t border-line pt-5 sm:grid-cols-3">
          <Usage label="Members" used={data.usage.members} max={data.limits.members} />
          <Usage label="Leaders" used={data.usage.leaders} max={data.limits.leaders} />
          <Usage label="Campuses" used={data.usage.campuses} max={data.limits.campuses} />
        </ul>
      </Card>
      <UpgradeHint
        members={data.usage.members}
        memberLimit={data.limits.members}
        keepDays={data.limits.recording_retention_days}
        chosen={
          data.requestedPlanId && data.requestedPlanId !== data.planId
            ? plans.data?.find((plan) => plan.id === data.requestedPlanId)?.name
            : undefined
        }
      />
      {plans.isError && <ErrorText>{plans.error.message}</ErrorText>}
      <div className="grid gap-4 md:grid-cols-2">
        {plans.data
          ?.filter((plan) => plan.id !== "free")
          // The plan chosen when applying comes first.
          .sort(
            (a, b) =>
              Number(b.id === data.requestedPlanId) - Number(a.id === data.requestedPlanId),
          )
          .map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              current={plan.id === data.planId && !data.lapsed}
              providers={data.providers}
            />
          ))}
      </div>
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
          {used} of {limit(max)}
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
  current,
  providers,
}: {
  plan: Plan;
  current: boolean;
  providers: PaymentProviderName[];
}) {
  const { can } = useChurch();
  const checkout = useStartCheckout();
  const currencies = Object.keys(plan.prices).filter((code) => plan.prices[code]?.monthly);
  const [currency, setCurrency] = useState(currencies[0] ?? "");
  const [provider, setProvider] = useState<PaymentProviderName | "">(providers[0] ?? "");
  const price = plan.prices[currency]?.monthly;

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>{plan.name}</CardEyebrow>
      {plan.description && <p className="text-small text-text-2">{plan.description}</p>}
      <p className="text-small">
        Up to {limit(plan.limits.members)} members, {limit(plan.limits.leaders)} leaders,{" "}
        {limit(plan.limits.campuses)} campuses
        {plan.limits.recording ? ", recording included" : ""}.
      </p>
      {current ? (
        <p className="text-small font-semibold">Your current plan</p>
      ) : currencies.length === 0 ? (
        <p className="text-small text-text-2">Prices for this plan have not been set yet.</p>
      ) : providers.length === 0 ? (
        <p className="text-small text-text-2">Online payment is not set up yet.</p>
      ) : !can("owner") ? (
        <p className="text-small text-text-2">Only the church owner can change the plan.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {price && <p className="font-display text-title">{money(price, currency)} / month</p>}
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
            disabled={!provider || checkout.isPending}
            onClick={() => provider && checkout.mutate({ planId: plan.id, provider, currency })}
          >
            {checkout.isPending ? "Opening payment page…" : `Upgrade to ${plan.name}`}
          </Button>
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
