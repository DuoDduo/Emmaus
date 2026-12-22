"use client";

import {
  Church,
  CircleHelp,
  House,
  LifeBuoy,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { THEME_STORAGE_KEY } from "@/components/layout/theme-script";
import { cn } from "@/lib/cn";
import { useMe } from "../api";
import { useAuth } from "../use-auth";

function initialsOf(name: string | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const letters = words.length > 1 ? [words[0]![0], words[words.length - 1]![0]] : [words[0]![0]];
  return letters.join("").toUpperCase();
}

const ITEM = cn(
  "flex min-h-11 w-full items-center gap-3 rounded-input px-3 text-left text-small",
  "font-semibold text-text no-underline hover:bg-panel",
);

function Item({
  href,
  icon,
  children,
  onClick,
}: {
  href?: string;
  icon: ReactNode;
  children: ReactNode;
  onClick?: () => void;
}) {
  if (href) {
    return (
      <Link role="menuitem" href={href} className={ITEM} onClick={onClick}>
        {icon}
        {children}
      </Link>
    );
  }
  return (
    <button role="menuitem" type="button" className={ITEM} onClick={onClick}>
      {icon}
      {children}
    </button>
  );
}

/**
 * The signed-in person's menu, opened from their initials: their account, their
 * churches, the Emmaus home page, help, light or dark theme, and signing out.
 */
export function UserMenu() {
  const { session, signOut } = useAuth();
  const me = useMe().data;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const menuId = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);

  // Close on a click outside, and on Escape (focus goes back to the button).
  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setDark(!dark);
  }

  async function leave() {
    setOpen(false);
    await signOut(); // this device only
    router.push("/");
  }

  const close = () => setOpen(false);
  const letters = initialsOf(me?.displayName);

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Your menu"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "grid size-10 place-items-center rounded-full bg-chip text-small font-semibold",
          "text-text ring-offset-2 hover:ring-2 hover:ring-line",
          open && "ring-2 ring-action",
        )}
      >
        {letters || <UserRound size={18} aria-hidden />}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Your menu"
          className={cn(
            "absolute right-0 top-full z-50 mt-2 w-64 rounded-card border border-line",
            "bg-surface p-1.5 shadow-[var(--shadow-overlay)]",
          )}
        >
          {me && (
            <div className="border-b border-line px-3 pb-2 pt-1.5">
              <p className="truncate text-small font-semibold text-text">{me.displayName}</p>
              {me.email && <p className="truncate text-small text-text-2">{me.email}</p>}
            </div>
          )}
          <div className="flex flex-col py-1">
            <Item href="/account" icon={<UserRound size={18} aria-hidden />} onClick={close}>
              Your account
            </Item>
            <Item href="/churches" icon={<Church size={18} aria-hidden />} onClick={close}>
              Your churches
            </Item>
            <Item href="/" icon={<House size={18} aria-hidden />} onClick={close}>
              Emmaus home page
            </Item>
            <Item href="/support" icon={<LifeBuoy size={18} aria-hidden />} onClick={close}>
              Help and support
            </Item>
            <Item href="/help" icon={<CircleHelp size={18} aria-hidden />} onClick={close}>
              Questions and answers
            </Item>
            {me?.isPlatformAdmin && (
              <Item href="/platform" icon={<ShieldCheck size={18} aria-hidden />} onClick={close}>
                Staff console
              </Item>
            )}
            <Item
              icon={dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
              onClick={toggleTheme}
            >
              {dark ? "Light theme" : "Dark theme"}
            </Item>
          </div>
          <div className="border-t border-line pt-1">
            <Item icon={<LogOut size={18} aria-hidden />} onClick={() => void leave()}>
              Sign out
            </Item>
          </div>
        </div>
      )}
    </div>
  );
}
