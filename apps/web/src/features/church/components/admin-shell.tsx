"use client";

import type { ReactNode } from "react";
import { GUTTER } from "@/components/layout/gutter";
import { cn } from "@/lib/cn";
import { useChurch } from "../church-context";
import { AdminNav } from "./admin-nav";
import { RequireChurchRole } from "./require-church-role";

/** The frame of the church admin area: a heading, the tabs, then the page. */
export function AdminShell({ children }: { children: ReactNode }) {
  const { church } = useChurch();
  return (
    <main
      className={cn(
        "grid w-full gap-6 py-8 sm:py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12",
        GUTTER,
      )}
    >
      <div className="flex min-w-0 flex-col gap-3 lg:gap-5 lg:sticky lg:top-24 lg:self-start">
        <p className="hidden truncate px-3 text-small font-semibold text-text lg:block">
          Manage {church.name}
        </p>
        <AdminNav />
      </div>
      <div className="min-w-0">
        <RequireChurchRole minimum="leader">{children}</RequireChurchRole>
      </div>
    </main>
  );
}

/** One admin page: its heading and content. */
export function AdminSection({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5 border-b border-line pb-5">
        <h1 className="text-h2">{title}</h1>
        {intro && <p className="max-w-2xl text-body text-text-2">{intro}</p>}
      </div>
      {children}
    </section>
  );
}
