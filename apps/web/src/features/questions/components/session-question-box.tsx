"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useRoomMessages } from "@/features/room/use-room-messages";
import {
  useAskQuestion,
  useRemoveQuestion,
  useSetQuestionStatus,
  useStudyQuestions,
  useVoteQuestion,
} from "../api";
import { QuestionBox } from "./question-box";

/**
 * The question box for a signed-in member or leader, on the session's page or in the
 * room. `onChanged` runs after each change (the room uses it to tell everyone else to
 * reload).
 */
export function SessionQuestionBox({
  sessionId,
  isLeader,
  onChanged,
}: {
  sessionId: string;
  isLeader: boolean;
  onChanged?: () => void;
}) {
  const list = useStudyQuestions(sessionId);
  const ask = useAskQuestion(sessionId);
  const vote = useVoteQuestion(sessionId);
  const status = useSetQuestionStatus(sessionId);
  const remove = useRemoveQuestion(sessionId);
  const confirm = useConfirm();
  const tell = () => onChanged?.();

  return (
    <QuestionBox
      questions={list.data}
      loading={list.isPending}
      error={list.error ?? ask.error ?? vote.error ?? status.error ?? remove.error}
      sending={ask.isPending}
      onAsk={(body, anonymous, done) =>
        ask.mutate(
          { body, anonymous },
          {
            onSuccess: () => {
              done();
              tell();
            },
          },
        )
      }
      onVote={(question) =>
        vote.mutate({ id: question.id, voted: !question.voted }, { onSuccess: tell })
      }
      onStatus={
        isLeader
          ? (question, next) =>
              status.mutate({ id: question.id, status: next }, { onSuccess: tell })
          : undefined
      }
      onRemove={async (question) => {
        const ok = await confirm({
          title: "Remove your question?",
          body: "It leaves the question box for everyone.",
          confirmLabel: "Remove",
          danger: true,
        });
        if (ok) remove.mutate(question.id, { onSuccess: tell });
      }}
    />
  );
}

/** The question box inside a live room: changes reach everyone straight away. Must be
 * inside <LiveKitRoom>. */
export function RoomQuestionBox({
  sessionId,
  isLeader,
}: {
  sessionId: string;
  isLeader: boolean;
}) {
  const { broadcast } = useRoomMessages();
  return (
    <SessionQuestionBox
      sessionId={sessionId}
      isLeader={isLeader}
      onChanged={() => broadcast({ type: "room.refresh", what: "questions" })}
    />
  );
}
