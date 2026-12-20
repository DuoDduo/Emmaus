import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { MyChurches } from "@/features/church/components/my-churches";

export const metadata: Metadata = { title: "Your churches" };

export default function Page() {
  return (
    <PageShell eyebrow="Signed in" title="Your churches">
      <RequireSignIn>
        <MyChurches />
      </RequireSignIn>
    </PageShell>
  );
}
