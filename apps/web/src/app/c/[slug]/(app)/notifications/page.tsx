import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { PreferencesForm } from "@/features/notifications/components/preferences-form";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return (
    <PageShell title="Notifications" intro="Reminders and messages from your church.">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <NotificationList />
        <PreferencesForm />
      </div>
    </PageShell>
  );
}
