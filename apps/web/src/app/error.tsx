"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonStyles, Card } from "@/components/ui";
import { reportError } from "@/lib/report-error";

/** Shown when a page breaks. The error goes to the staff console's error log. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-5 py-16">
      <Card className="flex flex-col gap-3">
        <p className="font-display text-title">Something went wrong on this page</p>
        <p className="text-body text-text-2">
          The Emmaus team has been told. Try again, and if it keeps happening, let us know.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/support" className={buttonStyles("secondary")}>
            Contact support
          </Link>
        </div>
      </Card>
    </main>
  );
}
