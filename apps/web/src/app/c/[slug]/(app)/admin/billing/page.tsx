import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { BillingScreen } from "@/features/billing/components/billing-screen";

export const metadata: Metadata = { title: "Plan and billing" };

export default function Page() {
  return (
    <AdminSection
      title="Plan and billing"
      intro="Your plan, what your church uses, and upgrading. Payments are checked first."
    >
      <RequireChurchRole minimum="admin">
        {/* useSearchParams needs a Suspense boundary in the App Router. */}
        <Suspense>
          <BillingScreen />
        </Suspense>
      </RequireChurchRole>
    </AdminSection>
  );
}
