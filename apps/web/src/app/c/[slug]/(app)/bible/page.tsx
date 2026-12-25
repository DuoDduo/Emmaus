import type { Metadata } from "next";
import { GUTTER } from "@/components/layout/gutter";
import { BibleReader } from "@/features/bible/components/bible-reader";

export const metadata: Metadata = { title: "Bible" };

export default function Page() {
  return (
    // No page heading on screen: the way to a passage comes first.
    <main className={`w-full pb-12 ${GUTTER}`}>
      <h1 className="sr-only">Bible</h1>
      <BibleReader />
    </main>
  );
}
