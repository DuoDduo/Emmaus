"use client";

import type { Session } from "@emmaus/shared";
import { QuizHostPanel } from "@/features/quiz/components/quiz-host-panel";
import { QuizPanel } from "@/features/quiz/components/quiz-panel";
import { RecordingControl } from "@/features/recordings/components/recording-control";
import { useIsLeader } from "../use-is-leader";
import { BiblePanel } from "./bible-panel";

/**
 * The panel beside the video. Leaders get the recording and quiz controls;
 * members get the recording badge and the questions as they appear.
 * Must be inside <LiveKitRoom>.
 */
export function RoomSidebar({ session }: { session: Session }) {
  const isLeader = useIsLeader();

  return (
    <aside className="flex flex-col gap-4 overflow-y-auto border-line bg-bg p-4 lg:border-l">
      <RecordingControl sessionId={session.id} isLeader={isLeader} />
      <BiblePanel initialReference={session.passage} />
      {isLeader ? <QuizHostPanel sessionId={session.id} /> : <QuizPanel />}
    </aside>
  );
}
