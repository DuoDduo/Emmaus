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
    <main className={cn("flex w-full flex-col gap-6 py-8 sm:py-10", GUTTER)}>
      <div className="flex flex-col gap-3">
        <p className="text-label font-semibold uppercase text-text-2">Manage {church.name}</p>
        <AdminNav />
      </div>
      <RequireChurchRole minimum="leader">{children}</RequireChurchRole>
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
      <div className="flex flex-col gap-1">
        <h1 className="text-h2">{title}</h1>
        {intro && <p className="text-body text-text-2">{intro}</p>}
      </div>
      {children}
    </section>
  );
}
