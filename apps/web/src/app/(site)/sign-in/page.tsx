import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <PageShell title="Welcome back" intro="Sign in with your email. No password needed.">
      <Suspense>
        <SignInForm />
      </Suspense>
    </PageShell>
  );
}
