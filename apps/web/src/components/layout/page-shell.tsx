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
}

/** The standard page body: full width, a title, then the content. */
export function PageShell({ title, intro, eyebrow, children }: PageShellProps) {
  return (
    <main className={cn("flex w-full flex-col gap-6 py-8 sm:py-10", GUTTER)}>
      <div className="flex flex-col gap-2">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="text-h2 sm:text-h1">{title}</h1>
        {intro && <p className="max-w-2xl text-body text-text-2">{intro}</p>}
      </div>
      {children}
    </main>
  );
}
