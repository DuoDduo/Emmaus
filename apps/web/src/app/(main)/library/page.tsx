import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RecordingList } from "@/features/recordings/components/recording-list";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <PageShell title="Library" intro="Watch studies and services you missed.">
      <RequireSignIn>
        <RecordingList />
      </RequireSignIn>
    </PageShell>
  );
}
