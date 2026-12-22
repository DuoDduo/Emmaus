import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { StaffInviteAccept } from "@/features/console/components/staff-invite-accept";

export const metadata: Metadata = { title: "Join the Emmaus team" };

/** /invite/staff/:token, the link an Emmaus owner sends a new member of staff. */
export default async function StaffInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <SplitPage
      eyebrow="You are invited"
      title="Join the Emmaus team"
      photo="motherChild"
      caption="Helping churches gather, study and pray together."
    >
      <StaffInviteAccept token={token} />
    </SplitPage>
  );
}
