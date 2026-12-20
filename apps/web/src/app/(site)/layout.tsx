import type { ReactNode } from "react";
import { EmmausLogo } from "@/components/brand/logo";
import { AppHeader } from "@/components/layout/app-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { AccountNav } from "@/features/auth/components/account-nav";

/** The public site and account pages: Emmaus's own header and footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader
        homeHref="/"
        identityLabel="Emmaus home"
        identity={<EmmausLogo />}
        links={[{ href: "/register", label: "Register a church", wideOnly: true }]}
        account={<AccountNav />}
      />
      {children}
      <SiteFooter />
    </>
  );
}
