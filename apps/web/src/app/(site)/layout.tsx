import type { ReactNode } from "react";
import { EmmausLogo } from "@/components/brand/logo";
import { AppHeader } from "@/components/layout/app-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { AccountNav } from "@/features/auth/components/account-nav";
import { RegisterCta } from "@/features/church/components/register-cta";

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
        cta={<RegisterCta />}
      />
      {children}
      <SiteFooter />
    </>
  );
}
