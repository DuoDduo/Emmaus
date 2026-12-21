import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { FindChurch } from "@/features/church/components/find-church";

export const metadata: Metadata = { title: "Find your church" };

/** Joining as an individual: find your church by name and ask to join. */
export default function Page() {
  return (
    <PageShell
      eyebrow="Join as an individual"
      title="Find your church"
      intro="Search for the church you attend, then ask to join. A church admin lets you in."
    >
      <FindChurch />
    </PageShell>
  );
}
