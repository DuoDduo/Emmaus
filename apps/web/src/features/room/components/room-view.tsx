"use client";

import "@livekit/components-styles";
import type { Session } from "@emmaus/shared";
import { AudioConference, LiveKitRoom } from "@livekit/components-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge, buttonStyles } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { RecordingControl } from "@/features/recordings/components/recording-control";
import { KIND_LABELS } from "@/features/sessions/kind-labels";
import { cn } from "@/lib/cn";
import { Reactions } from "./reactions";
import { RaiseHandButton } from "./raise-hand-button";
import { RoomStartAudio, RoomVoiceAudio, SpeakerVolumeButton } from "./speaker-volume";
import { RoomHands } from "./room-hands";
import { Conference } from "./conference";
import { DeviceNote, isDeviceError } from "./device-note";
import { RoomSidebar } from "./room-sidebar";
import { ScriptureStage } from "./scripture-stage";
import { SharedScriptureProvider } from "../shared-scripture";
import { useIsLeader } from "../use-is-leader";
import { ROOM_OPTIONS } from "../room-options";

interface RoomViewProps {
  session: Session;
  /** startMuted: the session's microphone setting says to join with the mic off. */
  join: { token: string; url: string; startMuted: boolean };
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
  const [deviceNote, setDeviceNote] = useState(false);
  // Only send people back to the schedule when they leave a room they were in,
  // not when the connection never opened.
  const connected = useRef(false);

  if (failure) {
    return (
      <div className="grid h-dvh place-items-center p-6">
        <div
          role="alert"
          className={cn(
            "flex max-w-md flex-col gap-4 rounded-card border border-line bg-surface p-8",
            "text-center",
          )}
        >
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
      options={ROOM_OPTIONS}
      // Livestream viewers only watch; the leader goes live from their controls.
      audio={!isLivestream && !join.startMuted}
      video={isStudy}
      onConnected={() => {
        connected.current = true;
      }}
      onError={(error) => {
        if (isDeviceError(error)) setDeviceNote(true);
        else setFailure(explain(error));
      }}
      onDisconnected={() => {
        if (connected.current) router.push(href("schedule"));
      }}
      data-lk-theme="default"
      className="emmaus-room h-dvh"
    >
      <SharedScriptureProvider>
        <div className="flex h-full flex-col">
          {/* Where am I: the session's name and kind, always in view. */}
          <header
            className={cn(
              "flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 text-text",
            )}
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate font-display text-title text-text">{session.title}</p>
              <p className="truncate text-small text-text-2">
                {KIND_LABELS[session.kind]}
                {session.passage && ` · ${session.passage}`}
              </p>
            </div>
            <SpeakerVolumeButton />
            <RaiseHandButton sessionId={session.id} />
            {/* Phones: recording lives here, always in view (the side panel has it on wide
              screens). */}
            <div className="lg:hidden">
              <HeaderRecording sessionId={session.id} />
            </div>
            {session.status === "live" && <Badge tone="live">Live</Badge>}
          </header>
          {deviceNote && <DeviceNote onClose={() => setDeviceNote(false)} />}

          {/* Phones: video on top, tools below, each with its share of the height. */}
          <div
            className={cn(
              "grid min-h-0 flex-1 grid-rows-[minmax(0,0.9fr)_minmax(0,1.1fr)]",
              "lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-1",
            )}
          >
            {/* overflow-hidden keeps the video's controls from spilling over the tools below. */}
            <div className="relative min-h-0 overflow-hidden">
              {isStudy || isLivestream ? <Conference /> : <AudioConference />}
              <RoomHands sessionId={session.id} />
              {/* The passage a leader shows goes over the video, for everyone. */}
              <ScriptureStage />
              <Reactions />
              <RoomStartAudio />
            </div>

            <div className="relative z-10 grid min-h-0">
              <RoomSidebar session={session} />
            </div>
          </div>
        </div>
      </SharedScriptureProvider>

      {/* VideoConference plays audio itself; the voice layout needs the renderer. */}
      {!isStudy && !isLivestream && <RoomVoiceAudio />}
    </LiveKitRoom>
  );
}

/** The record button (leaders) or "Recording" badge (members) for the top bar. Must be
 * inside <LiveKitRoom>, which is why it is its own component. */
function HeaderRecording({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  return <RecordingControl sessionId={sessionId} isLeader={isLeader} compact />;
}
