import type { Metadata } from "next";
import { Suspense } from "react";
import { SplitPage } from "@/components/layout/split-page";
import { ResetPassword } from "@/features/auth/components/reset-password";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
};

export default function Page() {
  return (
    <SplitPage
      eyebrow="Your account"
      title="Choose a new password"
      intro="Pick something you will remember. You can still sign in with an email link too."
      photo="outdoorReading"
      caption="Open the Word with your church, wherever you are today."
    >
      <Suspense>
        <ResetPassword />
      </Suspense>
    </SplitPage>
  );
}
