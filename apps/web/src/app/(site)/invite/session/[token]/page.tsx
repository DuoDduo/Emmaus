import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { SessionLinkAccept } from "@/features/sessions/components/session-link-accept";

export const metadata: Metadata = { title: "You are invited to a session" };

/** /invite/session/:token, a session's share link. Works signed out. Kept under
 * /invite so the static GitHub Pages build leaves it out with the other invitations. */
export default async function SessionLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <SplitPage
      eyebrow="You are invited"
      title="Join a session on Emmaus"
      photo="motherChild"
      caption="Studies, prayer and services, together, from home."
    >
      <SessionLinkAccept token={token} />
    </SplitPage>
  );
}
