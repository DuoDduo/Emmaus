import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";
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
  /** A main call to action shown after the account links (public site). */
  cta?: ReactNode;
}

/** Top bar: identity, main navigation, account links and the theme switch. */
export function AppHeader({
  homeHref,
  identity,
  identityLabel,
  links = [],
  account,
  accentColor,
  cta,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
      {accentColor && <div aria-hidden className="h-1" style={{ background: accentColor }} />}
      <div className={cn("flex h-16 w-full items-center justify-between gap-2 sm:gap-4", GUTTER)}>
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
          {cta}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
