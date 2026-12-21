import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";

interface PageShellProps {
  title: string;
  /** One short line under the title. */
  intro?: string;
  /** A small label above the title. */
  eyebrow?: string;
  children: ReactNode;
  /** A button or link beside the title: the page's main next step. */
  actions?: ReactNode;
}

/** The standard page body: full width, a title on a rule, then the content. */
export function PageShell({ title, intro, eyebrow, actions, children }: PageShellProps) {
  return (
    <main className={cn("flex w-full flex-col gap-8 py-8 sm:py-12", GUTTER)}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div className="flex min-w-0 flex-col gap-2">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className="text-h2 sm:text-h1">{title}</h1>
          {intro && <p className="max-w-2xl text-body text-text-2">{intro}</p>}
        </div>
        {actions}
      </div>
      {children}
    </main>
  );
}
