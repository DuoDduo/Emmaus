import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { BrandingForm } from "@/features/church/components/branding-form";

export const metadata: Metadata = { title: "Branding" };

export default function Page() {
  return (
    <AdminSection title="Branding" intro="How your church looks across Emmaus.">
      <RequireChurchRole minimum="pastor">
        <BrandingForm />
      </RequireChurchRole>
    </AdminSection>
  );
}
