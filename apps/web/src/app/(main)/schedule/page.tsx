import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { SessionList } from "@/features/sessions/components/session-list";

export const metadata: Metadata = { title: "Schedule" };

export default function SchedulePage() {
  return (
    <PageShell title="Schedule" intro="Studies, prayer rooms and Sunday services.">
      <RequireSignIn>
        <SessionList />
      </RequireSignIn>
    </PageShell>
  );
}
