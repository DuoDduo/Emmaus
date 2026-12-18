import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireRole } from "@/features/auth/components/require-role";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { SessionManage } from "@/features/sessions/components/session-manage";

export const metadata: Metadata = { title: "Manage session" };

interface ManagePageProps {
  params: Promise<{ id: string }>;
}

/** /schedule/:id is the leader's page for one session. */
export default async function ManageSessionPage({ params }: ManagePageProps) {
  const { id } = await params;
  return (
    <PageShell title="Manage session">
      <RequireSignIn>
        <RequireRole minimum="leader">
          <SessionManage sessionId={id} />
        </RequireRole>
      </RequireSignIn>
    </PageShell>
  );
}
