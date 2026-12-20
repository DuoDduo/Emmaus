import Link from "next/link";
import { cn } from "@/lib/cn";
import { EmmausSymbol } from "@/components/brand/logo";

/** Footer of the public site. */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div
        className={cn(
          "mx-auto flex max-w-5xl flex-col gap-4 px-5 py-8",
          "sm:flex-row sm:justify-between",
        )}
      >
        <div className="flex items-center gap-2 text-text-2">
          <EmmausSymbol size={20} />
          <span className="text-small">Emmaus. Walk the Word together.</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-4 text-small">
          <Link href="/register">Register a church</Link>
          <Link href="/sign-in">Sign in</Link>
          <Link href="/churches">Your churches</Link>
        </nav>
      </div>
    </footer>
  );
}
