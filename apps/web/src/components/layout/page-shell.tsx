import type { ReactNode } from "react";

interface PageShellProps {
  title: string;
  /** One short line under the title. */
  intro?: string;
  children: ReactNode;
}

/**
 * The standard page body: a title and the content column.
 * The header comes from app/(main)/layout.tsx.
 */
export function PageShell({ title, intro, children }: PageShellProps) {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-8 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 sm:text-h1">{title}</h1>
        {intro && <p className="text-body text-text-2">{intro}</p>}
      </div>
      {children}
    </main>
  );
}
