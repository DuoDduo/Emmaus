"use client";

import type { BillingPeriod, Plan } from "@emmaus/shared";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonStyles, Select } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { usePlans } from "@/features/billing/api";
import {
  currenciesOf,
  freeMonths,
  PeriodSwitch,
  planPrice,
  type PlanPrice,
} from "@/features/billing/plan-price";
import { cn } from "@/lib/cn";

type LimitValue = number | boolean | null | undefined;

export const PLAN_ROWS: { key: string; label: string; unit?: string }[] = [
  { key: "members", label: "Members" },
  { key: "leaders", label: "Leaders, pastors and admins" },
  { key: "campuses", label: "Campuses" },
  { key: "recording", label: "Recording and media library" },
  { key: "storage_gb", label: "Media storage", unit: "GB" },
  { key: "recording_retention_days", label: "Recordings kept for", unit: "days" },
];

/** The plan drawn in green: the first step up from Free. */
const FEATURED = "growth";

const LIME_BUTTON =
  "inline-flex h-11 items-center justify-center rounded-pill bg-brand-lime px-5 text-body " +
  "font-semibold text-brand-night no-underline hover:opacity-90";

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
  if (value === true) return <Check size={18} aria-label="Included" className="inline" />;
  if (value === false || value === 0) {
    return <Minus size={18} aria-label="Not included" className="inline" />;
  }
  if (value === null || value === undefined) return <span>Unlimited</span>;
  return <span>{unit ? `${value} ${unit}` : value.toLocaleString()}</span>;
}

/** An hour of recorded video, as Emmaus saves it (VIDEO_KBPS in services/recordings.py). */
const GB_PER_HOUR = 0.55;

/** "About 45 hours": rounded down, so a church never gets less than we say. */
function videoHours(storageGb: LimitValue): string {
  if (typeof storageGb !== "number") return "Unlimited";
  const hours = storageGb / GB_PER_HOUR;
  const step = hours < 10 ? 1 : hours < 100 ? 5 : 10;
  return `About ${Math.floor(hours / step) * step} hours`;
}

const upTo = (value: LimitValue) =>
  typeof value === "number" ? value.toLocaleString() : "Unlimited";

interface Row {
  label: string;
  value: (plan: Plan) => string | true;
}

const MEMBERS: Row = { label: "Members", value: ({ limits }) => upTo(limits.members) };
const LEADERS: Row = { label: "Leaders and admins", value: ({ limits }) => upTo(limits.leaders) };
const CAMPUSES: Row = { label: "Campuses", value: ({ limits }) => upTo(limits.campuses) };
const STORAGE: Row = {
  label: "Storage space",
  value: ({ limits }) =>
    typeof limits.storage_gb === "number" ? `${limits.storage_gb} GB` : "Unlimited",
};
const VIDEO: Row = {
  label: "Recorded video",
  value: ({ limits }) => videoHours(limits.storage_gb),
};
const KEPT: Row = {
  label: "Recordings kept",
  value: ({ limits }) =>
    limits.recording_retention_days
      ? `${limits.recording_retention_days} days`
      : "Until you delete",
};

/** The same lines on every card, in the same order, so the plans compare at a glance. */
const CARD_ROWS = [LEADERS, CAMPUSES, VIDEO, KEPT];

/** Not limited by plan: every church has these. */
const EVERY_PLAN = [
  "Video Bible studies",
  "Voice prayer rooms",
  "Sunday livestreams",
  "Shared Bible that follows the leader",
  "Live quizzes",
  "Guest links for visitors",
  "Attendance records",
  "Reminders by email and phone",
  "Android app",
];

const GROUPS: { title: string; note?: string; rows: Row[] }[] = [
  { title: "Your church", rows: [MEMBERS, LEADERS, CAMPUSES] },
  {
    title: "Recordings",
    note: "Sound-only sessions take far less space than video.",
    rows: [STORAGE, VIDEO, KEPT],
  },
  {
    title: "Gatherings",
    note: "The same in every plan.",
    rows: EVERY_PLAN.map((label) => ({ label, value: () => true as const })),
  },
];

/** The public plans, read from the API so this page always matches what is enforced. */
export function PricingTable() {
  const plans = usePlans();
  const me = useMe();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [chosenCurrency, setCurrency] = useState("");

  if (plans.isPending) return <LoadingText>Loading the plans…</LoadingText>;
  if (plans.isError) return <ErrorText>{plans.error.message}</ErrorText>;

  const currencies = currenciesOf(plans.data);
  const currency = chosenCurrency || (currencies[0] ?? "");
  const months = freeMonths(plans.data, currency);
  // Someone who already owns a church goes straight to paying for it.
  const owned = me.data?.churches.find((church) => church.role === "owner");

  function action(plan: Plan, price: PlanPrice | null): { href: string; label: string } {
    if (plan.id !== "free" && !price) return { href: "/contact?topic=plans", label: "Talk to us" };
    if (owned && plan.id !== "free") {
      const query = `plan=${encodeURIComponent(plan.id)}&period=${period}`;
      return { href: `/c/${owned.slug}/admin/billing?${query}`, label: `Upgrade to ${plan.name}` };
    }
    const href = `/register?plan=${encodeURIComponent(plan.id)}`;
    return { href, label: plan.id === "free" ? "Start free" : `Choose ${plan.name}` };
  }

  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-col gap-8">
        {currencies.length > 0 && (
          <div className="flex flex-wrap items-end justify-center gap-4">
            <PeriodSwitch
              name="pricing-period"
              value={period}
              onChange={setPeriod}
              note={months ? `${months} months free` : undefined}
            />
            {currencies.length > 1 && (
              <Select
                label="Currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              >
                {currencies.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            )}
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.data.map((plan) => {
            const price = planPrice(plan, currency, period);
            const featured = plan.id === FEATURED;
            const go = action(plan, price);
            return (
              <article
                key={plan.id}
                className={cn(
                  "flex flex-col gap-6 rounded-card border p-6",
                  featured
                    ? "border-brand-forest bg-brand-forest text-brand-paper"
                    : "border-line bg-surface",
                )}
              >
                <div className="flex flex-col gap-2">
                  <h2 className="text-h2">{plan.name}</h2>
                  <p className="text-body font-semibold">
                    {typeof plan.limits.members === "number"
                      ? `Up to ${plan.limits.members.toLocaleString()} members`
                      : "Any number of members"}
                  </p>
                  {plan.description && (
                    <p
                      className={cn(
                        "min-h-9 text-small",
                        featured ? "text-brand-paper/85" : "text-text-2",
                      )}
                    >
                      {plan.description}
                    </p>
                  )}
                </div>
                <PriceBlock free={plan.id === "free"} price={price} featured={featured} />
                <Link
                  href={go.href}
                  className={featured ? LIME_BUTTON : buttonStyles("secondary")}
                >
                  {go.label}
                </Link>
                <dl
                  className={cn(
                    "flex flex-col divide-y border-t text-small",
                    featured
                      ? "divide-brand-paper/20 border-brand-paper/20"
                      : "divide-line border-line",
                  )}
                >
                  {CARD_ROWS.map((row) => (
                    <div key={row.label} className="flex justify-between gap-3 py-2.5">
                      <dt className={featured ? "text-brand-paper/85" : "text-text-2"}>
                        {row.label}
                      </dt>
                      <dd className="text-right font-semibold">{row.value(plan)}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
      </div>
      <Comparison plans={plans.data} />
    </div>
  );
}

/** Same height in every card, so the buttons line up. */
function PriceBlock({
  free,
  price,
  featured,
}: {
  free: boolean;
  price: PlanPrice | null;
  featured: boolean;
}) {
  const quiet = cn("text-small", featured ? "text-brand-paper/85" : "text-text-2");
  return (
    <div className="flex min-h-[5.5rem] flex-col gap-1" aria-live="polite">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-[2.25rem] font-semibold leading-none">
          {free ? "Free" : (price?.amount ?? "Custom")}
        </span>
        {price && <span className={quiet}>{price.every}</span>}
      </p>
      <p className={quiet}>
        {free
          ? "No card needed. Stay as long as you like."
          : !price
            ? "A price that fits your churches."
            : price.perMonth
              ? [`About ${price.perMonth} a month.`, price.saving && `You save ${price.saving}.`]
                  .filter(Boolean)
                  .join(" ")
              : "Pay month by month."}
      </p>
    </div>
  );
}

/** Every limit side by side. Scrolls sideways on phones, with the first column in place. */
function Comparison({ plans }: { plans: Plan[] }) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="compare-plans">
      <h2 id="compare-plans" className="text-h2">
        Compare the plans
      </h2>
      <div
        className="overflow-x-auto rounded-card border border-line bg-surface"
        role="region"
        aria-labelledby="compare-plans"
        tabIndex={0}
      >
        <table className="w-full min-w-[44rem] table-fixed border-collapse text-left text-small">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="sticky left-0 bg-surface p-4 font-semibold">
                What you get
              </th>
              {plans.map((plan) => (
                <th key={plan.id} scope="col" className="p-4 font-semibold">
                  {plan.name}
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((group) => (
            <tbody key={group.title}>
              <tr className="border-b border-line bg-panel">
                <th scope="rowgroup" colSpan={plans.length + 1} className="px-4 py-3">
                  <span className="font-semibold">{group.title}</span>
                  {group.note && (
                    <span className="ml-2 font-normal text-text-2">{group.note}</span>
                  )}
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.label} className="border-b border-line">
                  <th scope="row" className="sticky left-0 bg-surface p-4 font-normal text-text-2">
                    {row.label}
                  </th>
                  {plans.map((plan) => {
                    const value = row.value(plan);
                    return (
                      <td key={plan.id} className="p-4 font-semibold">
                        {value === true ? (
                          <Check size={18} aria-label="Included" className="text-action" />
                        ) : (
                          value
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}
