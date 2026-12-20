import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { Suspense } from "react";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = { title: "Join" };

export default function Page() {
  return (
    <PageShell
      title="Join Emmaus"
      intro="Your name and email. We will send you a link; no password needed."
    >
      <Suspense>
        <SignUpForm />
      </Suspense>
    </PageShell>
  );
}
