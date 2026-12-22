import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { SupportScreen } from "@/features/support/components/support-screen";

export const metadata: Metadata = { title: "Help and support", robots: { index: false } };

export default function Page() {
  return (
    <PageShell
      eyebrow="Emmaus"
      title="Help and support"
      intro="Ask the Emmaus team anything: a question, something that isn't working, or an idea."
    >
      <RequireSignIn>
        <Suspense>
          <SupportScreen />
        </Suspense>
      </RequireSignIn>
    </PageShell>
  );
}
