import type { Metadata } from "next";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { RoomScreen } from "@/features/room/components/room-screen";

export const metadata: Metadata = { title: "Room" };

interface RoomPageProps {
  params: Promise<{ id: string }>;
}

/** /sessions/:id is the live room. It fills the screen, so it has no page header. */
export default async function RoomPage({ params }: RoomPageProps) {
  const { id } = await params;
  return (
    <RequireSignIn>
      <RoomScreen sessionId={id} />
    </RequireSignIn>
  );
}
