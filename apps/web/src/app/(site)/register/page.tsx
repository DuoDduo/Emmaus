import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RegisterForm } from "@/features/church/components/register-form";

export const metadata: Metadata = { title: "Register a church" };

export default function Page() {
  return (
    <SplitPage
      eyebrow="For church leaders"
      title="Register your church"
      intro="Pick a name and an address. You can set up everything else later."
      photo="worshipGele"
      caption="Give your church its own home for the Word, online."
    >
      <RequireSignIn>
        <RegisterForm />
      </RequireSignIn>
    </SplitPage>
  );
}
