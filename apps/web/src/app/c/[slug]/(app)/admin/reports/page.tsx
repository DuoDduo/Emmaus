import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { AttendanceReportView } from "@/features/structure/components/attendance-report";

export const metadata: Metadata = { title: "Attendance" };

export default function Page() {
  return (
    <AdminSection
      title="Attendance"
      intro="Who came and who has been away: each member, each session and each guest, counted from sessions joined online and people marked present."
    >
      <RequireChurchRole minimum="pastor">
        <AttendanceReportView />
      </RequireChurchRole>
    </AdminSection>
  );
}
