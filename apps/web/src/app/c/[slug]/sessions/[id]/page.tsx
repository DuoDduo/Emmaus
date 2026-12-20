import type { Metadata } from "next";
import { RoomScreen } from "@/features/room/components/room-screen";

export const metadata: Metadata = { title: "Room" };

/** /c/:slug/sessions/:id is the live room. It fills the screen, so it has no header. */
export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoomScreen sessionId={id} />;
}
