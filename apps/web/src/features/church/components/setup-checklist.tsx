"use client";

import { CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { Card, CardEyebrow } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useOnboarding } from "../api";
import { useChurch } from "../church-context";

/**
 * The church's setup steps, worked out from real data by the API.
 * Steps can be done in any order and at any time.
 */
export function SetupChecklist({ hideWhenDone = false }: { hideWhenDone?: boolean }) {
  const { slug, href } = useChurch();
  const { data, isPending, isError, error } = useOnboarding(slug);

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (hideWhenDone && data.completed === data.total) return null;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <CardEyebrow>Set up your church</CardEyebrow>
        <span className="text-small font-semibold text-text-2">
          {data.completed} of {data.total} done
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={data.total}
        aria-valuenow={data.completed}
        aria-label="Setup progress"
        className="h-2 overflow-hidden rounded-pill bg-chip"
      >
        <div
          className="h-full rounded-pill bg-action"
          style={{ width: `${(data.completed / data.total) * 100}%` }}
        />
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {data.steps.map((step) => {
          const Icon = step.done ? CheckCircle2 : Circle;
          return (
            <li key={step.key}>
              <Link
                href={href(step.href)}
                className="flex items-start gap-3 py-3 text-text no-underline hover:bg-panel"
              >
                <Icon
                  size={20}
                  aria-hidden
                  className={step.done ? "mt-0.5 text-success" : "mt-0.5 text-text-2"}
                />
                <span className="flex flex-col">
                  <span className="text-body font-semibold">
                    {step.title}
                    <span className="sr-only">{step.done ? " (done)" : " (to do)"}</span>
                  </span>
                  <span className="text-small text-text-2">{step.description}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
