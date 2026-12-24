import type { ReactNode } from "react";
import { EmmausLogo } from "@/components/brand/logo";
import { AppHeader } from "@/components/layout/app-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { AccountNav } from "@/features/auth/components/account-nav";
import { RegisterCta } from "@/features/church/components/register-cta";
import { SITE } from "@/lib/site";

/** Without JavaScript, scroll-in animations never run: show everything instead. */
const NO_SCRIPT_STYLE = "[data-reveal]{opacity:1!important;transform:none!important}";

/** Tells search engines what Emmaus is. Only facts; no ratings or prices. */
const STRUCTURED_DATA = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: SITE.name, url: `${SITE.url}/` },
    {
      "@type": "WebSite",
      name: SITE.name,
      url: `${SITE.url}/`,
      description: SITE.description,
    },
    {
      "@type": "WebApplication",
      name: SITE.name,
      url: `${SITE.url}/`,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any (web browser)",
      description: SITE.description,
    },
  ],
}).replace(/</g, "\\u003c");

/** The public site and account pages: Emmaus's own header and footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <noscript>
        <style>{NO_SCRIPT_STYLE}</style>
      </noscript>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />
      <AppHeader
        homeHref="/"
        identityLabel="Emmaus home"
        identity={<EmmausLogo />}
        links={[
          { href: "/#features", label: "Features" },
          { href: "/#walkthrough", label: "Watch the video" },
          { href: "/pricing", label: "Pricing" },
          { href: "/faq", label: "FAQs" },
          { href: "/contact", label: "Contact us" },
        ]}
        account={<AccountNav compact />}
        cta={<RegisterCta />}
      />
      {children}
      <SiteFooter />
    </>
  );
}
