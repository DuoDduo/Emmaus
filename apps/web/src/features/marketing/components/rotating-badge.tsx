import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** A round badge with text around its edge, like a stamp. Links to registration. */
export function RotatingBadge({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/register"
      aria-label="Register your church"
      className={cn(
        "relative grid size-28 place-items-center rounded-full shadow-lg",
        "bg-brand-forest text-brand-paper ring-4 ring-brand-paper",
        className,
      )}
    >
      <svg
        viewBox="0 0 120 120"
        aria-hidden
        className="absolute inset-0 size-full animate-spin-slow motion-reduce:animate-none"
      >
        <defs>
          <path id="emmaus-badge-ring" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
        </defs>
        <text className="fill-current text-[10.5px] font-semibold tracking-[0.2em]">
          <textPath href="#emmaus-badge-ring">WALK THE WORD TOGETHER · EMMAUS ·</textPath>
        </text>
      </svg>
      <span className="grid size-11 place-items-center rounded-full bg-brand-lime text-brand-night">
        <ArrowUpRight size={22} aria-hidden />
      </span>
    </Link>
  );
}
