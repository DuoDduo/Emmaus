import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { SessionList } from "@/features/sessions/components/session-list";

export const metadata: Metadata = { title: "Sessions" };

export default function Page() {
  return (
    <AdminSection title="Sessions" intro="Plan sessions, prepare quizzes and see recordings.">
      <SessionList />
    </AdminSection>
  );
}
