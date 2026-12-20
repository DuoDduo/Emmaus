import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RecordingList } from "@/features/recordings/components/recording-list";

export const metadata: Metadata = { title: "Library" };

export default function Page() {
  return (
    <PageShell title="Library" intro="Watch studies and services you missed.">
      <RecordingList />
    </PageShell>
  );
}
