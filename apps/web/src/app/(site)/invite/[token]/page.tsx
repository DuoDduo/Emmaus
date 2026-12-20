import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { InviteAccept } from "@/features/invitations/components/invite-accept";

export const metadata: Metadata = { title: "Invitation" };

/** /invite/:token, the link an admin sends. Works signed out. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <SplitPage
      eyebrow="You are invited"
      title="Join your church on Emmaus"
      photo="motherChild"
      caption="Studies, prayer and services, together, from home."
    >
      <InviteAccept token={token} />
    </SplitPage>
  );
}
