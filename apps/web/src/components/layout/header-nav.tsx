"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { NAV_LINK_CLASSES, type NavLink } from "./nav-link";

/** The current page's link, and every page beneath it, is marked. */
function isCurrent(pathname: string, href: string, all: NavLink[]): boolean {
  if (href.includes("#")) return false;
  if (pathname === href) return true;
  // The home link ("/c/grace") is current only on itself, not on the pages under it.
  const isHome = all.every((l) => l.href === href || l.href.startsWith(`${href}/`));
  return !isHome && pathname.startsWith(`${href}/`);
}

/**
 * The main links: inline on wide screens, behind a Menu button on phones and tablets,
 * unless the page has its own bar for them there (`mobileMenu={false}`).
 * `children` (account links, the theme switch) sit between the two: Menu comes last.
 */
export function HeaderNav({
  links,
  mobileMenu = true,
  children,
}: {
  links: NavLink[];
  mobileMenu?: boolean;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);

  // Close when the page changes, and on Escape (focus goes back to the button).
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (links.length === 0) return children;

  const items = links.map((link) => ({ ...link, current: isCurrent(pathname, link.href, links) }));

  return (
    <>
      <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
        {items.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.current ? "page" : undefined}
            className={cn(NAV_LINK_CLASSES, link.current && "bg-chip")}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {children}

      {mobileMenu && (
        <button
          ref={button}
          type="button"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className={cn(NAV_LINK_CLASSES, "w-10 justify-center lg:hidden")}
        >
          {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </button>
      )}

      {mobileMenu && open && (
        <nav
          id={panelId}
          aria-label="Main"
          className={cn(
            "absolute inset-x-0 top-full border-b border-line bg-surface lg:hidden",
            "shadow-[var(--shadow-overlay)]",
          )}
        >
          <ul className="flex flex-col px-3 py-2 sm:px-6">
            {items.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={link.current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex min-h-12 items-center rounded-input px-3 text-body font-semibold",
                    "text-text no-underline hover:bg-panel",
                    link.current && "bg-chip",
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
