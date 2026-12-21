import Link from "next/link";
import { EmmausSymbol } from "@/components/brand/logo";
import { PHOTO_CREDITS } from "@/lib/photos";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/#how", label: "How it works" },
      { href: "/register", label: "Register a church" },
    ],
  },
  {
    title: "Members",
    links: [
      { href: "/join", label: "Find your church" },
      { href: "/sign-up", label: "Join Emmaus" },
      { href: "/sign-in", label: "Sign in" },
      { href: "/churches", label: "Your churches" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/faq", label: "Questions and help" },
      { href: "/contact", label: "Contact us" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of service" },
      { href: "/privacy", label: "Privacy policy" },
    ],
  },
];

const WORDMARK =
  "pointer-events-none mt-4 select-none whitespace-nowrap pb-[0.14em] text-center " +
  "font-display text-[22vw] font-semibold leading-[0.8] text-action opacity-[0.14]";

/** Footer: brand, link columns, a bottom bar with legal links, and the large wordmark. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="overflow-hidden border-t border-line bg-bg">
      <div className={cn("flex w-full flex-col gap-12 pt-16", GUTTER)}>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
          <div className="flex flex-col gap-4">
            <span className="flex items-center gap-2 text-logo-ink">
              <EmmausSymbol size={30} />
              <span className="font-display text-h2 font-semibold">emmaus</span>
            </span>
            <p className="max-w-xs text-small text-text-2">
              Bible study, prayer and Sunday service for your church, in one place.
            </p>
            <p className="font-display text-body italic text-text">Walk the Word together.</p>
          </div>
          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3">
              <p className="text-label font-semibold uppercase text-text-2">{column.title}</p>
              {column.links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-small text-text no-underline hover:underline"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>

        <div
          className={cn(
            "flex flex-col gap-3 border-t border-line pt-6 text-small",
            "text-text-2 sm:flex-row sm:items-center",
            "sm:justify-between",
          )}
        >
          <p>© {year} Emmaus. All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap gap-5">
            <Link href="/terms" className="text-text-2 no-underline hover:underline">
              Terms
            </Link>
            <Link href="/privacy" className={cn("text-text-2 no-underline hover:underline")}>
              Privacy
            </Link>
            <Link href="/contact" className={cn("text-text-2 no-underline hover:underline")}>
              Contact
            </Link>
          </nav>
        </div>

        <p className="text-label text-text-2">
          Photographs from{" "}
          <a href="https://unsplash.com" rel="noopener noreferrer">
            Unsplash
          </a>{" "}
          by{" "}
          {PHOTO_CREDITS.map((name, index) => (
            <span key={name}>
              {index > 0 && ", "}
              <a href={`https://unsplash.com/@${name}`} rel="noopener noreferrer">
                @{name}
              </a>
            </span>
          ))}
          .
        </p>
      </div>

      <p aria-hidden className={WORDMARK}>
        emmaus
      </p>
    </footer>
  );
}
