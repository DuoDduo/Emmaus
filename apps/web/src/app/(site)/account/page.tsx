import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { AccountScreen } from "@/features/auth/components/account-screen";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";

export const metadata: Metadata = { title: "Account" };

export default function Page() {
  return (
    <PageShell eyebrow="Account" title="Your account">
      <RequireSignIn>
        <AccountScreen />
      </RequireSignIn>
    </PageShell>
  );
}
