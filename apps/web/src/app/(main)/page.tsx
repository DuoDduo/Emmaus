import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { SessionList } from "@/features/sessions/components/session-list";

/** Home: the next few sessions, with a way into the full schedule. */
export default function HomePage() {
  return (
    <PageShell title="Walk the Word together." intro="Here is what is coming up at church.">
      <RequireSignIn>
        <SessionList limit={3} />
        <Link href="/schedule" className="self-start text-body font-semibold">
          See the full schedule
        </Link>
      </RequireSignIn>
    </PageShell>
  );
}
