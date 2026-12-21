import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <SplitPage
      eyebrow="Welcome back"
      title="Sign in to Emmaus"
      intro="Use your email and password, or ask for a one-time sign-in link by email."
      photo="outdoorReading"
      caption="Open the Word with your church, wherever you are today."
    >
      <Suspense>
        <SignInForm />
      </Suspense>
    </SplitPage>
  );
}
