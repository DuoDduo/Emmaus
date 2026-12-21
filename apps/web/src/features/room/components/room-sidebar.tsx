"use client";

import type { Session } from "@emmaus/shared";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { QuizHostPanel } from "@/features/quiz/components/quiz-host-panel";
import { QuizPanel } from "@/features/quiz/components/quiz-panel";
import { RecordingControl } from "@/features/recordings/components/recording-control";
import { useEndRoom, useRefreshRoom } from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";
import { BiblePanel } from "./bible-panel";
import { ChatPanel } from "./chat-panel";
import { PeoplePanel } from "./people-panel";

/**
 * The panel beside the video. Leaders get the waiting room, recording, quiz and
 * room controls; members get the Bible, chat, hand raise and the questions.
 * Must be inside <LiveKitRoom>.
 */
export function RoomSidebar({ session }: { session: Session }) {
  const isLeader = useIsLeader();
  const router = useRouter();
  const { href } = useChurch();
  const refresh = useRefreshRoom(session.id);
  const end = useEndRoom(session.id);
  // Another person changed chat, hands or the waiting room: reload that part.
  useRoomMessages((message) => {
    if (message.type === "room.refresh") refresh(message.what);
  });

  function endForEveryone() {
    if (!window.confirm("End this session for everyone?")) return;
    end.mutate(undefined, { onSuccess: () => router.push(href(`admin/sessions/${session.id}`)) });
  }

  return (
    <aside className="flex flex-col gap-4 overflow-y-auto border-line bg-bg p-4 lg:border-l">
      <RecordingControl sessionId={session.id} isLeader={isLeader} />
      <PeoplePanel sessionId={session.id} />
      <BiblePanel initialReference={session.passage} />
      <ChatPanel sessionId={session.id} />
      {isLeader ? <QuizHostPanel sessionId={session.id} /> : <QuizPanel />}
      {isLeader && (
        <div className="flex flex-col gap-2">
          <Button variant="danger" onClick={endForEveryone} disabled={end.isPending}>
            End session for everyone
          </Button>
          {end.isError && <ErrorText>{end.error.message}</ErrorText>}
        </div>
      )}
    </aside>
  );
}
