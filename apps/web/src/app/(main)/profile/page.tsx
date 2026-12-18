import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { ProfileScreen } from "@/features/auth/components/profile-screen";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <PageShell title="Your profile">
      <RequireSignIn>
        <ProfileScreen />
      </RequireSignIn>
    </PageShell>
  );
}
