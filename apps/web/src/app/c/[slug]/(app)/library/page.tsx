import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { LibraryScreen } from "@/features/recordings/components/library-screen";

export const metadata: Metadata = { title: "Library" };

export default function Page() {
  return (
    <PageShell title="Library" intro="Watch and listen to studies, services and sermons.">
      <LibraryScreen />
    </PageShell>
  );
}
