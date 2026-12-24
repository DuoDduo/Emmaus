"use client";

import { useEffect } from "react";
import { Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { usePlans } from "@/features/billing/api";
import { currenciesOf, planPrice } from "@/features/billing/plan-price";
import { LimitCell, PLAN_ROWS } from "@/features/marketing/components/pricing-table";
import { cn } from "@/lib/cn";

type Choice = { id: string; name: string };

/** The public plans side by side, to compare and choose one while applying. Every church
 * starts on Free; the choice is kept and offered as the upgrade once the church opens. */
export function PlanPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (plan: Choice) => void;
}) {
  const plans = usePlans();

  // Fill in the name of a plan chosen on the pricing page, or fall back to Free.
  useEffect(() => {
    if (!plans.data) return;
    const chosen = plans.data.find((plan) => plan.id === value);
    const fallback = plans.data.find((plan) => plan.id === "free") ?? plans.data[0];
    const next = chosen ?? fallback;
    if (next) onChange({ id: next.id, name: next.name });
    // Only when the plans arrive, so the person's own choice is never overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.data]);

  if (plans.isPending) return <LoadingText>Loading the plans…</LoadingText>;
  if (plans.isError) return <ErrorText>{plans.error.message}</ErrorText>;

  const currency = currenciesOf(plans.data)[0] ?? "";

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-display text-title">Choose a plan</legend>
      <p className="text-small text-text-2">
        Every church starts on Free once it is approved. If you choose a paid plan, we will offer
        it to you under Manage &gt; Billing, so you can upgrade when you are ready.
      </p>
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {plans.data.map((plan) => {
          const selected = plan.id === value;
          const price = planPrice(plan, currency, "monthly");
          return (
            <label key={plan.id} className="cursor-pointer">
              <input
                type="radio"
                name="plan"
                value={plan.id}
                checked={selected}
                onChange={() => onChange({ id: plan.id, name: plan.name })}
                className="peer sr-only"
              />
              <Card
                className={cn(
                  "flex h-full flex-col gap-3 transition-colors",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-action",
                  selected ? "border-action ring-1 ring-action" : "hover:border-text-2",
                )}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <CardEyebrow>{plan.name}</CardEyebrow>
                  {selected && <span className="text-small font-semibold">Chosen</span>}
                </div>
                <p className="font-display text-title">
                  {plan.id === "free"
                    ? "Free"
                    : price
                      ? `${price.amount} ${price.every}`
                      : "Ask us"}
                </p>
                {plan.description && <p className="text-small text-text-2">{plan.description}</p>}
                <dl className="flex flex-col gap-1.5">
                  {PLAN_ROWS.map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-3">
                      <dt className="text-small">{row.label}</dt>
                      <dd className="text-small font-semibold">
                        <LimitCell value={plan.limits[row.key]} unit={row.unit} rowKey={row.key} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
