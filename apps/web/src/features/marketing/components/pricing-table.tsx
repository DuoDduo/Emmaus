"use client";

import type { Plan } from "@emmaus/shared";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { buttonStyles, Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { usePlans } from "@/features/billing/api";

type LimitValue = number | boolean | null | undefined;

const ROWS: { key: string; label: string; unit?: string }[] = [
  { key: "members", label: "Members" },
  { key: "leaders", label: "Leaders, pastors and admins" },
  { key: "campuses", label: "Campuses" },
  { key: "recording", label: "Recording and media library" },
  { key: "storage_gb", label: "Media storage", unit: "GB" },
];

function money(minor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}

/** Prices exactly as set in the plans table; nothing is shown that is not set there. */
function priceLines(plan: Plan): string[] {
  return Object.entries(plan.prices)
    .filter(([, price]) => typeof price.monthly === "number")
    .map(([currency, price]) => `${money(price.monthly ?? 0, currency)} a month`);
}

function LimitCell({ value, unit }: { value: LimitValue; unit?: string }) {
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
            <p className="font-display text-h2">{free ? "Free" : (prices[0] ?? "Ask us")}</p>
            {prices.slice(1).map((line) => (
              <p key={line} className="text-small text-text-2">
                or {line}
              </p>
            ))}
            {plan.description && <p className="text-body text-text-2">{plan.description}</p>}
            <dl className="flex flex-col gap-2">
              {ROWS.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3">
                  <dt className="text-small">{row.label}</dt>
                  <dd className="text-small font-semibold">
                    <LimitCell value={plan.limits[row.key]} unit={row.unit} />
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={free ? "/register" : "/contact"}
              className={buttonStyles(free ? "primary" : "secondary")}
            >
              {free ? "Register your church" : "Talk to us"}
            </Link>
          </Card>
        );
      })}
    </div>
  );
}
