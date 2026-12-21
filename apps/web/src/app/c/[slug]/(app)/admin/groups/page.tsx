import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { CampusManager } from "@/features/structure/components/campus-manager";
import { GroupManager } from "@/features/structure/components/group-manager";

export const metadata: Metadata = { title: "Groups and campuses" };

export default function Page() {
  return (
    <AdminSection
      title="Groups and campuses"
      intro="Ministries, departments and small groups, and the places your church meets."
    >
      <RequireChurchRole minimum="pastor">
        <div className="flex flex-col gap-6">
          <GroupManager />
          <CampusManager />
        </div>
      </RequireChurchRole>
    </AdminSection>
  );
}
