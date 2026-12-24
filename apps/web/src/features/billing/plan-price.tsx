"use client";

import type { BillingPeriod, Plan } from "@emmaus/shared";
import { cn } from "@/lib/cn";

/** Whole amounts without ".00", with the currency's own sign (₦30,000). */
export function money(minor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
}

/** Every currency at least one plan is priced in, in the order they were set. */
export function currenciesOf(plans: Plan[]): string[] {
  return [...new Set(plans.flatMap((plan) => Object.keys(plan.prices)))];
}

export interface PlanPrice {
  /** What is paid each time: a month's or a year's price. */
  amount: string;
  every: string;
  /** For a year: what that comes to each month. */
  perMonth?: string;
  /** For a year: what is saved against twelve monthly payments, if anything. */
  saving?: string;
}

/** The price exactly as set in the plans table, or null when that one is not set. */
export function planPrice(plan: Plan, currency: string, period: BillingPeriod): PlanPrice | null {
  const prices = plan.prices[currency];
  const minor = prices?.[period];
  if (!minor) return null;
  if (period === "monthly") return { amount: money(minor, currency), every: "a month" };
  const saved = (prices?.monthly ?? 0) * 12 - minor;
  return {
    amount: money(minor, currency),
    every: "a year",
    perMonth: money(Math.round(minor / 1200) * 100, currency),
    saving: saved > 0 ? money(saved, currency) : undefined,
  };
}

/** How many months a year's price leaves out, when it is the same for every priced plan. */
export function freeMonths(plans: Plan[], currency: string): number | null {
  const months = plans.flatMap((plan) => {
    const { monthly, yearly } = plan.prices[currency] ?? {};
    return monthly && yearly ? [12 - yearly / monthly] : [];
  });
  const first = months[0];
  if (!first || first < 0 || !Number.isInteger(first)) return null;
  return months.every((value) => value === first) ? first : null;
}

const PERIODS: { value: BillingPeriod; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

/** Monthly or yearly. Two real radio buttons, so keyboards and screen readers can use it. */
export function PeriodSwitch({
  name,
  value,
  onChange,
  note,
}: {
  name: string;
  value: BillingPeriod;
  onChange: (period: BillingPeriod) => void;
  /** Shown on Yearly, e.g. "2 months free". */
  note?: string;
}) {
  return (
    <fieldset className="inline-flex rounded-pill border border-line bg-surface p-1">
      <legend className="sr-only">Pay monthly or yearly</legend>
      {PERIODS.map((period) => {
        const chosen = period.value === value;
        return (
          <label
            key={period.value}
            className={cn(
              "relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-pill px-4",
              "text-small font-semibold transition-colors",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-action",
              chosen ? "bg-action text-on-action" : "text-text hover:bg-panel",
            )}
          >
            <input
              type="radio"
              name={name}
              value={period.value}
              checked={chosen}
              onChange={() => onChange(period.value)}
              className="sr-only"
            />
            {period.label}
            {period.value === "yearly" && note && (
              <span className="rounded-pill bg-brand-lime px-2 py-0.5 text-[12px] leading-4 text-brand-night">
                {note}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
