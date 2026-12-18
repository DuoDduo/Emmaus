import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireRole } from "@/features/auth/components/require-role";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { MemberList } from "@/features/members/components/member-list";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage() {
  return (
    <PageShell title="Members" intro="Everyone who has joined, and what they can do.">
      <RequireSignIn>
        <RequireRole minimum="admin">
          <MemberList />
        </RequireRole>
      </RequireSignIn>
    </PageShell>
  );
}
