import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <PageShell title="Welcome back" intro="Sign in with your email. No password needed.">
      <SignInForm />
    </PageShell>
  );
}
