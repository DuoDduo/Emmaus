"use client";

import type { PaymentProviderName, Plan } from "@emmaus/shared";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardEyebrow, Select } from "@/components/ui";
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
      <Card className="flex flex-col gap-2">
        <CardEyebrow>Current plan</CardEyebrow>
        <p className="font-display text-title">{data.planName}</p>
        <p className="text-small text-text-2">
          Status: {data.status}
          {data.currentPeriodEnd &&
            ` · paid until ${new Date(data.currentPeriodEnd).toLocaleDateString()}`}
        </p>
        {data.lapsed && (
          <p className="text-small text-error">
            This plan has lapsed, so the free plan's limits apply until it is renewed.
          </p>
        )}
        <ul className="mt-2 grid gap-1 text-small sm:grid-cols-3">
          <li>
            Members: {data.usage.members} of {limit(data.limits.members)}
          </li>
          <li>
            Leaders: {data.usage.leaders} of {limit(data.limits.leaders)}
          </li>
          <li>
            Campuses: {data.usage.campuses} of {limit(data.limits.campuses)}
          </li>
        </ul>
      </Card>
      {plans.isError && <ErrorText>{plans.error.message}</ErrorText>}
      <div className="grid gap-4 md:grid-cols-2">
        {plans.data
          ?.filter((plan) => plan.id !== "free")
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
  return (
    <Card>
      <p role="status" className="text-body">
        {status === "paid"
          ? "Payment confirmed. Your new plan is active."
          : status === "failed"
            ? "This payment could not be confirmed. Contact Emmaus support."
            : "Checking your payment with the provider…"}
      </p>
    </Card>
  );
}
