import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ThemeToggle } from "./theme-toggle";

export interface NavLink {
  href: string;
  label: string;
  /** Hidden on phones, where space is short. */
  wideOnly?: boolean;
}

/** Shared by header links and the account links next to them. */
export const NAV_LINK_CLASSES = cn(
  "shrink-0 rounded-pill px-3 py-2 text-small font-semibold",
  "text-text no-underline hover:bg-panel",
);

interface AppHeaderProps {
  /** Where the logo goes. */
  homeHref: string;
  /** The logo, or the church's name and mark. */
  identity: ReactNode;
  identityLabel: string;
  links?: NavLink[];
  /** Sign-in links, or the person's own links (features/auth/account-nav). */
  account?: ReactNode;
  /** Optional thin stripe in the church's own colour. */
  accentColor?: string | null;
}

/** Top bar: identity, main navigation, account links and the theme switch. */
export function AppHeader({
  homeHref,
  identity,
  identityLabel,
  links = [],
  account,
  accentColor,
}: AppHeaderProps) {
  return (
    <header className="border-b border-line bg-surface">
      {accentColor && <div aria-hidden className="h-1" style={{ background: accentColor }} />}
      <div
        className={cn(
          "mx-auto flex h-16 max-w-5xl items-center justify-between",
          "gap-2 px-4 sm:gap-4 sm:px-5",
        )}
      >
        <Link href={homeHref} aria-label={identityLabel} className="min-w-0 shrink-0 no-underline">
          {identity}
        </Link>

        <nav
          aria-label="Main"
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(NAV_LINK_CLASSES, link.wideOnly && "hidden sm:inline-block")}
            >
              {link.label}
            </Link>
          ))}
          {account}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
