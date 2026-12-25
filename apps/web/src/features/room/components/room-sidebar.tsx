"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import type { Session } from "@emmaus/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { useChurch } from "@/features/church/church-context";
import { QuizHostPanel } from "@/features/quiz/components/quiz-host-panel";
import { QuizPanel } from "@/features/quiz/components/quiz-panel";
import { sessionKeys } from "@/features/sessions/api";
import { RecordingControl } from "@/features/recordings/components/recording-control";
import { cn } from "@/lib/cn";
import { useChat, useEndRoom, useHands, useRefreshRoom, useWaiting } from "../room-api";
import { useSharedScripture } from "../shared-scripture";
import { useIsLeader } from "../use-is-leader";
import { canLead, useRoomMessages } from "../use-room-messages";
import { readingLayout } from "../reading-layout";
import { BiblePanel } from "./bible-panel";
import { ChatPanel } from "./chat-panel";
import { PeoplePanel } from "./people-panel";
import { questionKeys } from "@/features/questions/api";
import { RoomQuestionBox } from "@/features/questions/components/session-question-box";

type Tab = "bible" | "chat" | "questions" | "people" | "quiz";
const TABS: { id: Tab; label: string }[] = [
  { id: "bible", label: "Bible" },
  { id: "chat", label: "Chat" },
  { id: "questions", label: "Q&A" },
  { id: "people", label: "People" },
  { id: "quiz", label: "Quiz" },
];

/** Members' quiz tab before a quiz starts; hidden as soon as the quiz panel shows anything. */
/** What a number on a tab counts, for screen readers. */
const COUNT_LABELS: Partial<Record<Tab, string>> = {
  chat: " unread messages",
  people: " waiting or with a hand raised",
};

/**
 * Chat messages from others since this person last had the Chat tab open, remembered
 * per session on this device so the count survives a reload.
 */
function useUnreadChat(sessionId: string, chatOpen: boolean): number {
  const chat = useChat(sessionId);
  const { data: me } = useMe();
  const key = `emmaus:chat-seen:${sessionId}`;
  const [seen, setSeen] = useState("");
  const messages = chat.data ?? [];
  const latest = messages.reduce((max, m) => (m.createdAt > max ? m.createdAt : max), "");

  useEffect(() => {
    setSeen(window.localStorage.getItem(key) ?? "");
  }, [key]);

  useEffect(() => {
    if (!chatOpen || !latest || latest <= seen) return;
    window.localStorage.setItem(key, latest);
    setSeen(latest);
  }, [chatOpen, latest, seen, key]);

  if (chatOpen) return 0;
  return messages.filter((m) => m.createdAt > seen && m.profileId !== me?.id).length;
}

const QUIZ_PLACEHOLDER =
  "px-1 py-6 text-center text-small text-text-2 [&:not(:only-child)]:hidden";

/**
 * The panel beside the video, in four tabs so one thing has the room's attention
 * at a time. Every tab stays loaded underneath, so the Bible keeps following the
 * leader and a quiz question is never missed: members are taken to it when it
 * opens, and other tabs show a dot when something new arrives.
 * Must be inside <LiveKitRoom>.
 */
export function RoomSidebar({ session }: { session: Session }) {
  const isLeader = useIsLeader();
  const { onStage, choosing, setChoosing } = useSharedScripture();
  const router = useRouter();
  const { href, slug } = useChurch();
  const queryClient = useQueryClient();
  const refresh = useRefreshRoom(session.id);
  const confirm = useConfirm();
  const end = useEndRoom(session.id);
  const waiting = useWaiting(session.id, isLeader);
  const hands = useHands(session.id);
  const [tab, setTab] = useState<Tab>("bible");
  const unreadChat = useUnreadChat(session.id, tab === "chat");
  const [unseen, setUnseen] = useState<Set<Tab>>(new Set());
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({
    bible: null,
    chat: null,
    questions: null,
    people: null,
    quiz: null,
  });

  // The tab on screen, read by room messages that may arrive between renders.
  const shown = useRef<Tab>("bible");

  function flag(which: Tab) {
    if (which === shown.current) return;
    setUnseen((all) => (all.has(which) ? all : new Set(all).add(which)));
  }

  function open(which: Tab) {
    shown.current = which;
    setTab(which);
    setUnseen((all) => {
      const next = new Set(all);
      next.delete(which);
      return next;
    });
  }

  // Another person changed chat, hands or the waiting room: reload that part.
  useRoomMessages((message, _from, sender) => {
    if (message.type === "room.refresh") {
      if (message.what === "session") {
        // A leader changed a setting such as who may use their microphone.
        void queryClient.invalidateQueries({ queryKey: sessionKeys.detail(slug, session.id) });
        return;
      }
      if (message.what === "questions") {
        void queryClient.invalidateQueries({
          queryKey: questionKeys.forSession(slug, session.id),
        });
        flag("questions");
        return;
      }
      refresh(message.what);
      flag(message.what === "chat" ? "chat" : "people");
    }
    // Only a leader shows a passage or runs a quiz.
    if (!canLead(sender)) return;
    if (message.type === "bible.goto") flag("bible");
    // A question has a time limit: take members straight to it.
    if (message.type === "quiz.question" && !isLeader) open("quiz");
    // The answer and the board, and the end of the quiz: take members there too.
    if ((message.type === "quiz.reveal" || message.type === "quiz.results") && !isLeader) {
      open("quiz");
    }
  });

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TABS.findIndex((t) => t.id === tab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length]!.id;
    open(next);
    tabRefs.current[next]?.focus();
  }

  async function endForEveryone() {
    const ok = await confirm({
      title: "End this session for everyone?",
      body: "Everyone leaves the room.",
      confirmLabel: "End session",
      danger: true,
    });
    if (!ok) return;
    end.mutate(undefined, { onSuccess: () => router.push(href(`admin/sessions/${session.id}`)) });
  }

  const counts: Partial<Record<Tab, number>> = {
    chat: unreadChat,
    people: (waiting.data?.length ?? 0) + (hands.data?.length ?? 0),
  };

  return (
    <aside
      aria-label="Session tools"
      data-reading={readingLayout(onStage, tab === "bible", choosing)}
      className="flex min-h-0 flex-col border-t border-line bg-bg text-text lg:border-l lg:border-t-0"
    >
      <div className="flex flex-col gap-3 p-3">
        {isLeader && (
          <Button
            variant="secondary"
            size="sm"
            className="emmaus-room-tool"
            onClick={() => open("people")}
          >
            Manage people and microphones
          </Button>
        )}
        {/* On phones the record button sits in the room's top bar instead. */}
        <div className="hidden lg:block">
          <RecordingControl sessionId={session.id} isLeader={isLeader} />
        </div>
        <div role="tablist" aria-label="Session tools" className="grid grid-cols-5 gap-1">
          {TABS.map((item) => {
            const selected = tab === item.id;
            const count = counts[item.id] ?? 0;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                id={`room-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`room-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => {
                  // Phones: the Bible tab folds away under a shared passage. Tap to unfold it.
                  if (item.id === "bible" && selected && onStage) setChoosing(!choosing);
                  else open(item.id);
                }}
                onKeyDown={onTabKey}
                className={cn(
                  "relative flex h-10 items-center justify-center gap-1.5 rounded-input",
                  "text-small font-semibold",
                  selected ? "bg-chip text-text" : "text-text-2 hover:bg-panel hover:text-text",
                )}
              >
                {item.label}
                {count > 0 && (
                  <span className="rounded-pill bg-action px-1.5 text-label text-on-action">
                    {count}
                    <span className="sr-only">{COUNT_LABELS[item.id]}</span>
                  </span>
                )}
                {count === 0 && unseen.has(item.id) && (
                  <span aria-hidden className="size-1.5 rounded-full bg-action" />
                )}
                {unseen.has(item.id) && <span className="sr-only"> (new)</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="emmaus-room-tool min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <TabPanel id="bible" current={tab}>
          <BiblePanel initialReference={session.passage} />
        </TabPanel>
        <TabPanel id="chat" current={tab}>
          <ChatPanel sessionId={session.id} />
        </TabPanel>
        <TabPanel id="questions" current={tab}>
          <RoomQuestionBox sessionId={session.id} isLeader={isLeader} />
        </TabPanel>
        <TabPanel id="people" current={tab}>
          <PeoplePanel sessionId={session.id} />
        </TabPanel>
        <TabPanel id="quiz" current={tab}>
          {isLeader ? <QuizHostPanel sessionId={session.id} /> : <QuizPanel />}
          {!isLeader && (
            <p className={QUIZ_PLACEHOLDER}>
              When the leader starts a quiz, the question appears here.
            </p>
          )}
        </TabPanel>
      </div>

      {isLeader && (
        <div className="emmaus-room-tool flex flex-col gap-2 border-t border-line p-3">
          <Button variant="danger" onClick={endForEveryone} disabled={end.isPending}>
            End session for everyone
          </Button>
          {end.isError && <ErrorText>{end.error.message}</ErrorText>}
        </div>
      )}
    </aside>
  );
}

/** One tab's content. Hidden tabs stay mounted so they keep listening to the room. */
function TabPanel({ id, current, children }: { id: Tab; current: Tab; children: ReactNode }) {
  return (
    <div
      id={`room-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`room-tab-${id}`}
      hidden={id !== current}
      className="flex flex-col gap-3"
    >
      {children}
    </div>
  );
}
