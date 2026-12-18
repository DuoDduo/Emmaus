import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireRole } from "@/features/auth/components/require-role";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { SessionForm } from "@/features/sessions/components/session-form";

export const metadata: Metadata = { title: "Plan a session" };

export default function NewSessionPage() {
  return (
    <PageShell title="Plan a session" intro="It appears in everyone's schedule straight away.">
      <RequireSignIn>
        <RequireRole minimum="leader">
          <SessionForm />
        </RequireRole>
      </RequireSignIn>
    </PageShell>
  );
}
