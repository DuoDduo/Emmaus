import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { AdminOverview } from "@/features/church/components/admin-overview";

export const metadata: Metadata = { title: "Overview" };

export default function Page() {
  return (
    <AdminSection title="Overview">
      <AdminOverview />
    </AdminSection>
  );
}
