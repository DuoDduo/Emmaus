import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { InvitationList } from "@/features/invitations/components/invitation-list";
import { InviteForm } from "@/features/invitations/components/invite-form";
import { JoinRequests } from "@/features/members/components/join-requests";
import { MemberList } from "@/features/members/components/member-list";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage() {
  return (
    <AdminSection title="Members" intro="Invite people, approve requests and choose roles.">
      <RequireChurchRole minimum="admin">
        {/* People first (requests need a decision); inviting sits beside them on wide screens. */}
        <div className="grid items-start gap-8 2xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="flex flex-col gap-8">
            <section className="flex flex-col gap-3">
              <h2 className="text-title">Waiting to join</h2>
              <JoinRequests />
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="text-title">Members</h2>
              <MemberList />
            </section>
          </div>
          <div className="flex flex-col gap-8 2xl:sticky 2xl:top-24">
            <InviteForm />
            <section className="flex flex-col gap-3">
              <h2 className="text-title">Open invitations</h2>
              <InvitationList />
            </section>
          </div>
        </div>
      </RequireChurchRole>
    </AdminSection>
  );
}
