import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { DangerZone } from "@/features/church/components/danger-zone";
import { SettingsForm } from "@/features/church/components/settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <AdminSection title="Settings" intro="Your church's details and who can find it.">
      <RequireChurchRole minimum="pastor">
        <div className="flex max-w-3xl flex-col gap-10">
          <SettingsForm />
          <DangerZone />
        </div>
      </RequireChurchRole>
    </AdminSection>
  );
}
