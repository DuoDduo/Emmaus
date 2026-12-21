import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { RequireChurchRole } from "@/features/church/components/require-church-role";
import { MessageSettingsForm } from "@/features/notifications/components/message-settings-form";

export const metadata: Metadata = { title: "Messages" };

const INTRO =
  "How your church's emails and notices read: who they are from, a greeting, a sign-off " +
  "and your own wording.";

export default function Page() {
  return (
    <AdminSection title="Messages" intro={INTRO}>
      <RequireChurchRole minimum="pastor">
        <MessageSettingsForm />
      </RequireChurchRole>
    </AdminSection>
  );
}
