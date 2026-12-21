"use client";

import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { RecordingList } from "@/features/recordings/components/recording-list";
import { MyReminders } from "@/features/sessions/components/my-reminders";
import { SessionList } from "@/features/sessions/components/session-list";
import { useChurch } from "../church-context";
import { ChurchAbout } from "./church-about";
import { ManageShortcuts } from "./manage-shortcuts";
import { SetupChecklist } from "./setup-checklist";

/** A church's home: welcome, setup (admins), the management tools for leaders and up,
 * what is coming up, recordings, about. */
export function ChurchHome() {
  const { church, href, can } = useChurch();

  return (
    <PageShell
      title={church.name}
      intro={church.welcomeMessage ?? church.tagline ?? "Walk the Word together."}
    >
      {can("admin") && <SetupChecklist hideWhenDone />}

      {can("leader") && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-title">Manage {church.name}</h2>
            <Link href={href("admin")} className="text-small font-semibold">
              Overview
            </Link>
          </div>
          <ManageShortcuts />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-title">Coming up</h2>
          <Link href={href("schedule")} className="text-small font-semibold">
            Full schedule
          </Link>
        </div>
        <SessionList limit={3} />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-title">Recently recorded</h2>
          <Link href={href("library")} className="text-small font-semibold">
            Library
          </Link>
        </div>
        <RecordingList limit={3} />
      </section>

      <MyReminders />

      <ChurchAbout />
    </PageShell>
  );
}
