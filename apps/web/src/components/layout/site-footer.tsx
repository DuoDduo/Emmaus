import Link from "next/link";
import { EmmausSymbol } from "@/components/brand/logo";
import { PHOTO_CREDITS } from "@/lib/photos";
import { cn } from "@/lib/cn";
import { GUTTER } from "./gutter";

const COLUMNS = [
  {
    title: "Emmaus",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how", label: "How it works" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/register", label: "Register a church" },
      { href: "/sign-up", label: "Join Emmaus" },
      { href: "/sign-in", label: "Sign in" },
    ],
  },
  {
    title: "Your account",
    links: [
      { href: "/churches", label: "Your churches" },
      { href: "/account", label: "Account" },
    ],
  },
];

// A tight line height plus bottom padding keeps the letters inside the footer
// (a negative margin with overflow-hidden cut them off entirely).
const WORDMARK =
  "pointer-events-none mt-8 select-none whitespace-nowrap pb-[0.14em] text-center " +
  "font-display text-[22vw] font-semibold leading-[0.8] text-action opacity-[0.14]";

/** Footer: link columns, photo credits, and the Emmaus name very large at the bottom. */
export function SiteFooter() {
  return (
    <footer className="overflow-hidden border-t border-line bg-bg">
      <div className={cn("flex w-full flex-col gap-12 pt-16", GUTTER)}>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-3">
            <span className="flex items-center gap-2 text-logo-ink">
              <EmmausSymbol size={28} />
              <span className="font-display text-title font-semibold">emmaus</span>
            </span>
            <p className="max-w-xs text-small text-text-2">
              Bible study, prayer and Sunday service for your church, in one place. Walk the Word
              together.
            </p>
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
