import type { ReactNode } from "react";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { ChurchGate } from "@/features/church/components/church-gate";

/** Everything under /c/:slug: signed-in members of that church only. */
export default async function ChurchLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <RequireSignIn>
      <ChurchGate slug={slug}>{children}</ChurchGate>
    </RequireSignIn>
  );
}
