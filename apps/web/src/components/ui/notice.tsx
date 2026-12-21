import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type NoticeTone = "info" | "success" | "warning" | "error";

const TONES: Record<NoticeTone, { box: string; icon: LucideIcon; iconClass: string }> = {
  info: { box: "border-line bg-panel", icon: Info, iconClass: "text-text-2" },
  success: { box: "border-success/30 bg-success/8", icon: CircleCheck, iconClass: "text-success" },
  warning: {
    box: "border-warning/30 bg-warning/8",
    icon: TriangleAlert,
    iconClass: "text-warning",
  },
  error: { box: "border-error/30 bg-error/6", icon: CircleAlert, iconClass: "text-error" },
};

interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  /** A button or link: what to do next. */
  action?: ReactNode;
  className?: string;
}

/**
 * A message that stays on the page: a result, a warning or a next step.
 * Errors are announced at once; everything else politely.
 */
export function Notice({ tone = "info", title, children, action, className }: NoticeProps) {
  const { box, icon: Icon, iconClass } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-card border p-4", box, className)}
    >
      <Icon size={20} aria-hidden className={cn("mt-0.5 shrink-0", iconClass)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="text-body font-semibold text-text">{title}</p>}
        {children && <div className="text-small text-text">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}
