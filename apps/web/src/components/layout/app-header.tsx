import Link from "next/link";
import type { ReactNode } from "react";
import { EmmausLogo, EmmausSymbol } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { ThemeToggle } from "./theme-toggle";

const NAV_LINKS = [
  // On phones the logo already goes home, so this link only shows from `sm` up.
  { href: "/", label: "Home", wideOnly: true },
  { href: "/schedule", label: "Schedule" },
  { href: "/library", label: "Library" },
];

/** Shared by the header links and the account links next to them. */
export const NAV_LINK_CLASSES = cn(
  "shrink-0 rounded-pill px-3 py-2 text-small font-semibold",
  "text-text no-underline hover:bg-panel",
);

interface AppHeaderProps {
  /** Sign-in links, or the member's own links (see features/auth/account-nav). */
  account?: ReactNode;
}

/** Top bar on every page: logo, main navigation, account links and the theme switch. */
export function AppHeader({ account }: AppHeaderProps) {
  return (
    <header className="border-b border-line bg-surface">
      <div
        className={cn(
          "mx-auto flex h-16 max-w-5xl items-center justify-between",
          "gap-2 px-4 sm:gap-4 sm:px-5",
        )}
      >
        <Link href="/" aria-label="Emmaus home" className="shrink-0">
          <span className="hidden sm:inline-flex">
            <EmmausLogo />
          </span>
          <span className="sm:hidden">
            <EmmausSymbol size={28} />
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]"
        >
          {NAV_LINKS.map((link) => (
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
