"use client";

import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/cn";
import { PASSWORD_RULES, passwordStrength, type Strength } from "../password-rules";

const STRENGTH: Record<
  Exclude<Strength, "empty">,
  { label: string; bars: number; color: string }
> = {
  weak: { label: "Weak", bars: 1, color: "bg-error" },
  fair: { label: "Almost there", bars: 2, color: "bg-warning" },
  good: { label: "Good", bars: 3, color: "bg-success" },
  strong: { label: "Strong", bars: 4, color: "bg-success" },
};

/**
 * What a new password needs, ticked off as the person types, with a strength meter.
 * Shown under every "choose a password" field so nobody has to guess the rules.
 */
export function PasswordRulesList({ password, id }: { password: string; id?: string }) {
  const strength = passwordStrength(password);
  const meter = strength === "empty" ? undefined : STRENGTH[strength];

  return (
    <div id={id} className="flex flex-col gap-2 rounded-input bg-chip px-3 py-2.5">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={cn(
                "h-1.5 flex-1 rounded-pill",
                meter && bar <= meter.bars ? meter.color : "bg-line",
              )}
            />
          ))}
        </div>
        <span className="w-24 text-right text-small font-semibold" aria-live="polite">
          {meter ? meter.label : "Strength"}
        </span>
      </div>
      <p className="text-small font-semibold">Your password needs:</p>
      <ul className="flex flex-col gap-1">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(password);
          return (
            <li
              key={rule.key}
              className={cn(
                "flex items-center gap-2 text-small",
                met ? "text-success" : "text-text-2",
              )}
            >
              {met ? <Check size={14} aria-hidden /> : <Circle size={14} aria-hidden />}
              <span>
                {rule.label}
                <span className="sr-only">{met ? " (done)" : " (not yet)"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
