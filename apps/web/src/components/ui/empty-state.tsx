import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

/** What a list shows when there is nothing in it yet. */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 px-6 py-10 text-center",
        "rounded-card border border-dashed border-line",
      )}
    >
      <p className="font-display text-title text-text">{title}</p>
      {description && <p className="max-w-sm text-body text-text-2">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
