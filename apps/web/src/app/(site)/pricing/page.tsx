import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { PricingTable } from "@/features/marketing/components/pricing-table";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Emmaus plans for churches of every size. Register your church free, and " +
    "upgrade when you need more.",
  alternates: { canonical: "pricing/" },
};

export default function Page() {
  return (
    <PageShell
      eyebrow="Pricing"
      title="Start free, grow when you are ready"
      intro="Every church starts on the free plan. Upgrade from Manage > Billing at any time."
    >
      <PricingTable />
      <p className="text-small text-text-2">
        Pay by card through Paystack or Stripe, one month at a time. If a payment lapses, the free
        plan&apos;s limits apply until it is renewed; nothing is deleted.
      </p>
    </PageShell>
  );
}
