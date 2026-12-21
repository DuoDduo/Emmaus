import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { BibleReader } from "@/features/bible/components/bible-reader";

export const metadata: Metadata = { title: "Bible" };

export default function Page() {
  return (
    <PageShell title="Bible" intro="Read, bookmark and keep your own notes.">
      <BibleReader />
    </PageShell>
  );
}
