import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { SessionForm } from "@/features/sessions/components/session-form";

export const metadata: Metadata = { title: "Plan a session" };

export default function Page() {
  return (
    <AdminSection title="Plan a session" intro="It appears in everyone's schedule straight away.">
      <SessionForm />
    </AdminSection>
  );
}
