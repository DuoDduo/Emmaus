"use client";

import "@livekit/components-styles";
import type { Session } from "@emmaus/shared";
import {
  AudioConference,
  LiveKitRoom,
  RoomAudioRenderer,
  VideoConference,
} from "@livekit/components-react";
import { useRouter } from "next/navigation";
import { useChurch } from "@/features/church/church-context";
import { RoomSidebar } from "./room-sidebar";

interface RoomViewProps {
  session: Session;
  join: { token: string; url: string };
}

/**
 * The live room: video (or voice-only) on the left, the shared Bible and
 * leader's controls on the right. LiveKit's prebuilt components handle tiles and controls.
 */
export function RoomView({ session, join }: RoomViewProps) {
  const router = useRouter();
  const { href } = useChurch();
  const isStudy = session.kind === "study";
  const isLivestream = session.kind === "livestream";

  return (
    <LiveKitRoom
      serverUrl={join.url}
      token={join.token}
      connect
      // Livestream viewers only watch; the leader goes live from their controls.
      audio={!isLivestream}
      video={isStudy}
      onDisconnected={() => router.push(href("schedule"))}
      data-lk-theme="default"
      className="h-dvh"
    >
      <div className="grid h-full lg:grid-cols-[1fr_380px]">
        <div className="min-h-0">
          {isStudy || isLivestream ? <VideoConference /> : <AudioConference />}
        </div>

        <RoomSidebar session={session} />
      </div>

      {/* VideoConference plays audio itself; the voice layout needs the renderer. */}
      {!isStudy && !isLivestream && <RoomAudioRenderer />}
    </LiveKitRoom>
  );
}
