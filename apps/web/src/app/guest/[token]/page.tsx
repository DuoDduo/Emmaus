import type { Metadata } from "next";
import { GuestJoin } from "@/features/guests/components/guest-join";

export const metadata: Metadata = { title: "Join as a guest" };

/** /guest/:token: join one session from its share link with a name and email, no
 * account. Full screen (no site header) because the room opens here. Left out of the
 * static GitHub Pages build, like /invite. */
export default async function GuestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GuestJoin token={token} />;
}
