import type { Metadata } from "next";
import { SplitPage } from "@/components/layout/split-page";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RegisterForm } from "@/features/church/components/register-form";

export const metadata: Metadata = {
  title: "Bring your church to Emmaus",
  description:
    "Register your church on Emmaus: your own name and colours, with live Bible " +
    "studies, prayer rooms and livestreams for your members.",
  alternates: { canonical: "register/" },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const { plan } = await searchParams;
  return (
    <SplitPage
      eyebrow="For church leaders"
      title="Bring your church to Emmaus"
      intro="Compare the plans, tell us about your church, and we will email you."
      photo="worshipGele"
      caption="Give your church its own home for the Word, online."
      narrowPhoto
    >
      <RequireSignIn>
        <RegisterForm initialPlan={typeof plan === "string" ? plan : undefined} />
      </RequireSignIn>
    </SplitPage>
  );
}
