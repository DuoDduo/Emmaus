import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SessionList } from "@/features/sessions/components/session-list";

export const metadata: Metadata = { title: "Schedule" };

export default function Page() {
  return (
    <PageShell title="Schedule" intro="Studies, prayer meetings and services.">
      <SessionList />
    </PageShell>
  );
}
