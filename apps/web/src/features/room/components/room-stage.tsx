"use client";

import { ControlBar, ParticipantAudioTile, TrackLoop, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import type { ReactNode } from "react";
import { Conference } from "./conference";
import { CameraControl } from "./camera-control";
import { MicrophoneControl } from "./microphone-control";
import { RoomVoiceAudio } from "./speaker-volume";

function VoiceStage() {
  const tracks = useTracks([Track.Source.Microphone]);
  return (
    <div className="emmaus-stage h-full overflow-y-auto p-3">
      <TrackLoop tracks={tracks}>
        <ParticipantAudioTile />
      </TrackLoop>
      <RoomVoiceAudio />
    </div>
  );
}

/** Presentation and controls occupy separate rows, so scripture cannot cover the controls. */
export function RoomStage({
  kind,
  children,
}: {
  kind: "study" | "voice" | "livestream";
  children: ReactNode;
}) {
  return (
    <div className="emmaus-room-stage">
      <div className="emmaus-presentation">
        {kind === "voice" ? <VoiceStage /> : <Conference />}
        {children}
      </div>
      <div className="emmaus-room-controls">
        <MicrophoneControl livestream={kind === "livestream"} />
        {kind !== "voice" && <CameraControl />}
        <ControlBar
          controls={{
            microphone: false,
            chat: false,
            settings: false,
            camera: false,
            ...(kind === "voice" ? { camera: false, screenShare: false } : {}),
          }}
        />
      </div>
    </div>
  );
}
