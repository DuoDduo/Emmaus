import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = { title: "Join" };

export default function SignUpPage() {
  return (
    <PageShell
      title="Join Emmaus"
      intro="Tell us your name and email. We will send you a link; no password needed."
    >
      <SignUpForm />
    </PageShell>
  );
}
