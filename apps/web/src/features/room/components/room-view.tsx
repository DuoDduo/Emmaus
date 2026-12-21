"use client";

import "@livekit/components-styles";
import type { Session } from "@emmaus/shared";
import {
  AudioConference,
  LiveKitRoom,
  RoomAudioRenderer,
  VideoConference,
} from "@livekit/components-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonStyles } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { Reactions } from "./reactions";
import { RoomSidebar } from "./room-sidebar";

interface RoomViewProps {
  session: Session;
  join: { token: string; url: string };
}

/** Plain words for the errors people actually hit when a room will not open. */
function explain(error: Error): string {
  const text = error.message.toLowerCase();
  if (text.includes("token") || text.includes("401") || text.includes("not allowed")) {
    return (
      "The video service turned this connection down. The church's LiveKit keys may be " +
      "set up wrongly: Emmaus staff can check them on the platform page."
    );
  }
  if (text.includes("permission") || text.includes("notallowederror")) {
    return "Your browser blocked the microphone or camera. Allow them for this site, then retry.";
  }
  return "We could not connect you to the room. Check your internet connection and try again.";
}

/**
 * The live room: video (or voice-only) on the left, the shared Bible, chat and leader's
 * controls on the right. LiveKit's prebuilt components give the tiles and the control bar
 * (microphone, camera, screen share, leave); reactions float over the video.
 */
export function RoomView({ session, join }: RoomViewProps) {
  const router = useRouter();
  const { href } = useChurch();
  const isStudy = session.kind === "study";
  const isLivestream = session.kind === "livestream";
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Only send people back to the schedule when they leave a room they were in,
  // not when the connection never opened.
  const connected = useRef(false);

  if (failure) {
    return (
      <div className="grid h-dvh place-items-center p-6">
        <div className="flex max-w-md flex-col gap-4 text-center">
          <h1 className="text-h2">The room did not open</h1>
          <p className="text-body text-text-2">{failure}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              className={buttonStyles("primary")}
              onClick={() => {
                setFailure(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
            <Link href={href("schedule")} className={buttonStyles("secondary")}>
              Back to the schedule
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LiveKitRoom
      key={attempt}
      serverUrl={join.url}
      token={join.token}
      connect
      // Livestream viewers only watch; the leader goes live from their controls.
      audio={!isLivestream}
      video={isStudy}
      onConnected={() => {
        connected.current = true;
      }}
      onError={(error) => setFailure(explain(error))}
      onDisconnected={() => {
        if (connected.current) router.push(href("schedule"));
      }}
      data-lk-theme="default"
      className="h-dvh"
    >
      <div className="grid h-full lg:grid-cols-[1fr_380px]">
        <div className="relative min-h-0">
          {isStudy || isLivestream ? <VideoConference /> : <AudioConference />}
          <Reactions />
        </div>

        <RoomSidebar session={session} />
      </div>

      {/* VideoConference plays audio itself; the voice layout needs the renderer. */}
      {!isStudy && !isLivestream && <RoomAudioRenderer />}
    </LiveKitRoom>
  );
}
