"use client";

import {
  CarouselLayout,
  ConnectionQualityIndicator,
  ConnectionStateToast,
  ControlBar,
  FocusLayout,
  FocusLayoutContainer,
  GridLayout,
  isTrackReference,
  LayoutContextProvider,
  ParticipantName,
  ParticipantTile,
  RoomAudioRenderer,
  TrackMutedIndicator,
  useCreateLayoutContext,
  usePinnedTracks,
  useTrackRefContext,
  useTracks,
  VideoTrack,
} from "@livekit/components-react";
import { RoomEvent, Track } from "livekit-client";
import { MonitorUp } from "lucide-react";
import { useEffect, useRef } from "react";
import { useSpeakerGain } from "./speaker-volume";

/** "Grace Adeyemi" -> "GA". Guests show as "Name (guest)", so the label is left out. */
export function initials(name: string): string {
  const words = name
    .replace(/\(guest\)/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words[words.length - 1]![0]] : [words[0]?.[0]];
  return letters.filter(Boolean).join("").toUpperCase() || "?";
}

/**
 * One person in the room: their video when the camera is on, otherwise a circle with
 * their initials (LiveKit shows the placeholder whenever the camera is off). Their name,
 * a muted-mic sign and "(you)" sit along the bottom. A shared screen shows as "Name's
 * screen".
 */
function Tile() {
  const trackRef = useTrackRefContext();
  const participant = trackRef.participant;
  const name = participant.name || "Guest";
  const isScreen = trackRef.source === Track.Source.ScreenShare;

  return (
    <ParticipantTile className="emmaus-tile">
      {isTrackReference(trackRef) && <VideoTrack trackRef={trackRef} />}
      <div className="lk-participant-placeholder emmaus-tile-placeholder">
        <span className="emmaus-avatar" aria-hidden>
          {initials(name)}
        </span>
      </div>
      <div className="lk-participant-metadata">
        <div className="lk-participant-metadata-item emmaus-tile-name">
          {isScreen ? (
            <>
              <MonitorUp size={14} aria-hidden />
              <span>{name}&apos;s screen</span>
            </>
          ) : (
            <>
              <TrackMutedIndicator
                trackRef={{ participant, source: Track.Source.Microphone }}
                show="muted"
              />
              <ParticipantName />
              {participant.isLocal && <span className="emmaus-tile-you">(you)</span>}
            </>
          )}
        </div>
        <ConnectionQualityIndicator className="lk-participant-metadata-item" />
      </div>
    </ParticipantTile>
  );
}

/**
 * The video part of the room, in Emmaus's own tiles: everyone in a grid (it pages when
 * many people join), a shared screen takes the stage with people in a strip beside it,
 * and the control bar (microphone, camera, share, leave) always stays in view below.
 * Built from LiveKit's layout parts, like its VideoConference, without its unsaved chat.
 */
export function Conference() {
  const gain = useSpeakerGain();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { updateOnlyOn: [RoomEvent.ActiveSpeakersChanged], onlySubscribed: false },
  );
  const layoutContext = useCreateLayoutContext();
  const focusTrack = usePinnedTracks(layoutContext)?.[0];
  const autoFocused = useRef<string | null>(null);

  const screenShares = tracks
    .filter(isTrackReference)
    .filter((track) => track.publication.source === Track.Source.ScreenShare);
  const screenKey = screenShares
    .map((track) => `${track.publication.trackSid}_${track.publication.isSubscribed}`)
    .join();

  // A new shared screen takes the stage; when it stops, everyone goes back to the grid.
  useEffect(() => {
    const first = screenShares.find((track) => track.publication.isSubscribed);
    if (first && autoFocused.current === null) {
      layoutContext.pin.dispatch?.({ msg: "set_pin", trackReference: first });
      autoFocused.current = first.publication.trackSid;
    } else if (
      autoFocused.current &&
      !screenShares.some((track) => track.publication.trackSid === autoFocused.current)
    ) {
      layoutContext.pin.dispatch?.({ msg: "clear_pin" });
      autoFocused.current = null;
    }
  }, [screenKey]);

  const others = tracks.filter(
    (track) =>
      !focusTrack ||
      track.participant.identity !== focusTrack.participant.identity ||
      track.source !== focusTrack.source,
  );

  return (
    <LayoutContextProvider value={layoutContext}>
      <div className="emmaus-stage flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 p-2">
          {focusTrack ? (
            <FocusLayoutContainer className="h-full">
              <CarouselLayout tracks={others}>
                <Tile />
              </CarouselLayout>
              <FocusLayout trackRef={focusTrack} />
            </FocusLayoutContainer>
          ) : (
            <GridLayout tracks={tracks} className="h-full">
              <Tile />
            </GridLayout>
          )}
        </div>
        <ControlBar controls={{ chat: false, settings: false }} />
      </div>
      <RoomAudioRenderer volume={gain} />
      <ConnectionStateToast />
    </LayoutContextProvider>
  );
}
