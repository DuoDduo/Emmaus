import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { AuditLog } from "@/features/church/components/audit-log";

export const metadata: Metadata = { title: "Audit log" };

export default function Page() {
  return (
    <AdminSection title="Audit log" intro="Who changed what, and when.">
      <RequireChurchRole minimum="admin">
        <AuditLog />
      </RequireChurchRole>
    </AdminSection>
  );
}
