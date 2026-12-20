import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { InviteAccept } from "@/features/invitations/components/invite-accept";

export const metadata: Metadata = { title: "Invitation" };

/** /invite/:token, the link an admin sends. Works signed out. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <PageShell title="Your invitation">
      <InviteAccept token={token} />
    </PageShell>
  );
}
