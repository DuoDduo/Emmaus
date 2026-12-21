import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RegisterForm } from "@/features/church/components/register-form";

export const metadata: Metadata = { title: "Bring your church to Emmaus" };

export default function Page() {
  return (
    <SplitPage
      eyebrow="For church leaders"
      title="Bring your church to Emmaus"
      intro="Tell us about your church. We check every application, then email you."
      photo="worshipGele"
      caption="Give your church its own home for the Word, online."
    >
      <RequireSignIn>
        <RegisterForm />
      </RequireSignIn>
    </SplitPage>
  );
}
