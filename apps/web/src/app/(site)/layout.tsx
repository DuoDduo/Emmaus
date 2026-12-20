import Link from "next/link";
import type { ReactNode } from "react";
import { EmmausLogo } from "@/components/brand/logo";
import { AppHeader } from "@/components/layout/app-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { buttonStyles } from "@/components/ui";
import { AccountNav } from "@/features/auth/components/account-nav";
import { cn } from "@/lib/cn";

/** Without JavaScript, scroll-in animations never run: show everything instead. */
const NO_SCRIPT_STYLE = "[data-reveal]{opacity:1!important;transform:none!important}";

/** The public site and account pages: Emmaus's own header and footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <noscript>
        <style>{NO_SCRIPT_STYLE}</style>
      </noscript>
      <AppHeader
        homeHref="/"
        identityLabel="Emmaus home"
        identity={<EmmausLogo />}
        links={[
          { href: "/#features", label: "Features", wideOnly: true },
          { href: "/#how", label: "How it works", wideOnly: true },
        ]}
        account={<AccountNav compact />}
        cta={
          <Link
            href="/register"
            className={cn(buttonStyles("primary", "sm"), "hidden shrink-0 md:inline-flex")}
          >
            Register a church
          </Link>
        }
      />
      {children}
      <SiteFooter />
    </>
  );
}
