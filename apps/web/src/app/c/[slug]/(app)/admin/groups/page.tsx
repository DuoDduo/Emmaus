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
        {/* Groups are the main work; campuses are fewer and change rarely. */}
        <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <GroupManager />
          <CampusManager />
        </div>
      </RequireChurchRole>
    </AdminSection>
  );
}
