import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { AnnouncementForm } from "@/features/notifications/components/announcement-form";

export const metadata: Metadata = { title: "Announcements" };

export default function Page() {
  return (
    <AdminSection
      title="Announcements"
      intro="Send one message to every active member, in Emmaus and by email."
    >
      <RequireChurchRole minimum="pastor">
        <AnnouncementForm />
      </RequireChurchRole>
    </AdminSection>
  );
}
