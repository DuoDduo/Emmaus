import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <PageShell title="This road does not lead anywhere" intro="The page you wanted is not here.">
      <Link href="/" className={buttonStyles("secondary") + " self-start"}>
        Go home
      </Link>
    </PageShell>
  );
}
