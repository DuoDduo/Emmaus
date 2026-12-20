import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RegisterForm } from "@/features/church/components/register-form";

export const metadata: Metadata = { title: "Register a church" };

export default function Page() {
  return (
    <PageShell
      title="Register your church"
      intro="Pick a name and an address. You can set up the rest later."
    >
      <RequireSignIn>
        <RegisterForm />
      </RequireSignIn>
    </PageShell>
  );
}
