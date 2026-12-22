import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { ConsoleScreen } from "@/features/console/components/console-screen";

export const metadata: Metadata = { title: "Staff console", robots: { index: false } };

export default function Page() {
  return (
    <PageShell eyebrow="Emmaus staff" title="Staff console">
      <RequireSignIn>
        {/* useSearchParams needs a Suspense boundary in the App Router. */}
        <Suspense>
          <ConsoleScreen />
        </Suspense>
      </RequireSignIn>
    </PageShell>
  );
}
