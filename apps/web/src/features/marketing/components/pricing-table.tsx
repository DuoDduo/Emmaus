"use client";

import type { Plan } from "@emmaus/shared";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { usePlans } from "@/features/billing/api";

type LimitValue = number | boolean | null | undefined;

export const PLAN_ROWS: { key: string; label: string; unit?: string }[] = [
  { key: "members", label: "Members" },
  { key: "leaders", label: "Leaders, pastors and admins" },
  { key: "campuses", label: "Campuses" },
  { key: "recording", label: "Recording and media library" },
  { key: "storage_gb", label: "Media storage", unit: "GB" },
  { key: "recording_retention_days", label: "Recordings kept for", unit: "days" },
];

function money(minor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}

/** Prices exactly as set in the plans table; nothing is shown that is not set there. */
export function priceLines(plan: Plan): string[] {
  return Object.entries(plan.prices)
    .filter(([, price]) => typeof price.monthly === "number")
    .map(([currency, price]) => `${money(price.monthly ?? 0, currency)} a month`);
}

/** The headline price: Free, the first price set, or "Ask us" when none is set yet. */
export function headlinePrice(plan: Plan): string {
  if (plan.id === "free") return "Free";
  return priceLines(plan)[0] ?? "Ask us";
}

export function LimitCell({
  value,
  unit,
  rowKey,
}: {
  value: LimitValue;
  unit?: string;
  rowKey?: string;
}) {
  // No keep-time means items stay until a leader deletes them.
  if (rowKey === "recording_retention_days" && !value) return <span>Until you delete</span>;
  if (value === true) return <Check size={18} aria-label="Included" className="text-action" />;
  if (value === false || value === 0) {
    return <Minus size={18} aria-label="Not included" className="text-text-2" />;
  }
  if (value === null || value === undefined) return <span>Unlimited</span>;
  return <span>{unit ? `${value} ${unit}` : value.toLocaleString()}</span>;
}

/** The public plans, read from the API so this page always matches what is enforced. */
export function PricingTable() {
  const plans = usePlans();

  if (plans.isPending) return <LoadingText />;
  if (plans.isError) return <ErrorText>{plans.error.message}</ErrorText>;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {plans.data.map((plan) => {
        const prices = priceLines(plan);
        const free = plan.id === "free";
        return (
          <Card key={plan.id} className="flex flex-col gap-4">
            <CardEyebrow>{plan.name}</CardEyebrow>
            <p className="font-display text-h2">{headlinePrice(plan)}</p>
            {prices.slice(1).map((line) => (
              <p key={line} className="text-small text-text-2">
                or {line}
              </p>
            ))}
            {plan.description && <p className="text-body text-text-2">{plan.description}</p>}
            <dl className="flex flex-col gap-2">
              {PLAN_ROWS.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3">
                  <dt className="text-small">{row.label}</dt>
                  <dd className="text-small font-semibold">
                    <LimitCell value={plan.limits[row.key]} unit={row.unit} rowKey={row.key} />
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={`/register?plan=${encodeURIComponent(plan.id)}`}
              className={buttonStyles(free ? "primary" : "secondary")}
            >
              {free ? "Start free" : `Choose ${plan.name}`}
            </Link>
          </Card>
        );
      })}
    </div>
  );
}
