import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { Directory } from "@/features/members/components/directory";

export const metadata: Metadata = { title: "People" };

export default function Page() {
  return (
    <PageShell title="People" intro="Everyone in this church.">
      <Directory />
    </PageShell>
  );
}
