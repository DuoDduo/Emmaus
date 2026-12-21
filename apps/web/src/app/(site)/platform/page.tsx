import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { PlatformScreen } from "@/features/platform/components/platform-screen";

export const metadata: Metadata = { title: "Platform admin", robots: { index: false } };

export default function Page() {
  return (
    <PageShell eyebrow="Emmaus staff" title="Platform admin">
      <RequireSignIn>
        <PlatformScreen />
      </RequireSignIn>
    </PageShell>
  );
}
