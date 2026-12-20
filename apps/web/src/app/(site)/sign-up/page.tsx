import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { Suspense } from "react";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = { title: "Join" };

export default function Page() {
  return (
    <SplitPage
      eyebrow="New to Emmaus"
      title="Join Emmaus"
      intro="Your name and email. We will send you a link; no password needed."
      photo="youthGroup"
      caption="Join your church's studies, prayer and services from your phone."
    >
      <Suspense>
        <SignUpForm />
      </Suspense>
    </SplitPage>
  );
}
