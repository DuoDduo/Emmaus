import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { SessionManage } from "@/features/sessions/components/session-manage";

export const metadata: Metadata = { title: "Session" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminSection title="Session">
      <SessionManage sessionId={id} />
    </AdminSection>
  );
}
