import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";
import { HeaderNav } from "./header-nav";
import type { NavLink } from "./nav-link";
import { ThemeToggle } from "./theme-toggle";

export { NAV_LINK_CLASSES, type NavLink } from "./nav-link";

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
  /** False when the page shows its own bar of links on small screens (no Menu button). */
  mobileMenu?: boolean;
}

/**
 * Top bar: identity, main navigation, account links and the theme switch.
 * A solid bar (no see-through blur), so text under it never muddies the links.
 */
export function AppHeader({
  homeHref,
  identity,
  identityLabel,
  links = [],
  account,
  accentColor,
  cta,
  mobileMenu = true,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      {accentColor && <div aria-hidden className="h-1" style={{ background: accentColor }} />}
      <div className={cn("flex h-16 w-full items-center justify-between gap-2 sm:gap-4", GUTTER)}>
        <Link href={homeHref} aria-label={identityLabel} className="min-w-0 shrink-0 no-underline">
          {identity}
        </Link>

        <div className="flex min-w-0 items-center gap-1">
          <HeaderNav links={links} mobileMenu={mobileMenu}>
            {account}
            {cta}
            <ThemeToggle />
          </HeaderNav>
        </div>
      </div>
    </header>
  );
}
