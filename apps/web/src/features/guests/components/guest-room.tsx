"use client";

import "@livekit/components-styles";
import type { GuestPass, SessionLinkPreview } from "@emmaus/shared";
import { LiveKitRoom, useRoomContext } from "@livekit/components-react";
import { decodeMessage, encodeMessage } from "@emmaus/shared";
import { useDataChannel } from "@livekit/components-react";
import { Hand } from "lucide-react";
import { DisconnectReason } from "livekit-client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Badge, Button, Card, CardEyebrow } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { BibleSourceContext, type BibleSource } from "@/features/room/bible-api";
import { BiblePanel } from "@/features/room/components/bible-panel";
import { RoomStage } from "@/features/room/components/room-stage";
import { DeviceNote, isDeviceError } from "@/features/room/components/device-note";
import { ScriptureStage } from "@/features/room/components/scripture-stage";
import { readingLayout } from "@/features/room/reading-layout";
import { SharedScriptureProvider, useSharedScripture } from "@/features/room/shared-scripture";
import { RoomStartAudio, SpeakerVolumeButton } from "@/features/room/components/speaker-volume";
import { QuestionBox } from "@/features/questions/components/question-box";
import { HandsQueue } from "@/features/room/components/hands-queue";
import { ScreenNotice } from "@/features/room/components/mic-controls";
import { cn } from "@/lib/cn";
import {
  guestFetch,
  useGuestAskQuestion,
  useGuestChat,
  useGuestHands,
  useGuestQuestions,
  useGuestRefresh,
  useGuestSendChat,
  useGuestSetHand,
  useGuestVoteQuestion,
} from "../api";
import { ROOM_OPTIONS } from "@/features/room/room-options";

const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

interface GuestRoomProps {
  token: string;
  preview: SessionLinkPreview;
  pass: GuestPass;
  join: { token: string; url: string; startMuted: boolean; identity: string };
  /** The host took the guest out (they can ask again), or they left. */
  onLeft: (removed: boolean) => void;
}

/** Room messages from others ("reload the chat", "reload the hands"). */
function useRefreshFromRoom(token: string) {
  const refresh = useGuestRefresh(token);
  const { send } = useDataChannel((received) => {
    const message = decodeMessage(received.payload);
    if (
      message?.type === "room.refresh" &&
      (message.what === "chat" || message.what === "hands" || message.what === "questions")
    ) {
      void refresh(message.what);
    }
  });
  return (what: "chat" | "hands" | "questions") =>
    send(encodeMessage({ type: "room.refresh", what }), { reliable: true });
}

/** The session's question box for a guest: ask (with or without their name) and vote. */
function GuestQuestions({ token, pass }: { token: string; pass: GuestPass }) {
  const list = useGuestQuestions(token, pass);
  const ask = useGuestAskQuestion(token, pass);
  const vote = useGuestVoteQuestion(token, pass);
  const tell = useRefreshFromRoom(token);
  return (
    <QuestionBox
      questions={list.data}
      loading={list.isPending}
      error={list.error ?? ask.error ?? vote.error}
      sending={ask.isPending}
      onAsk={(body, anonymous, done) =>
        ask.mutate(
          { body, anonymous },
          {
            onSuccess: () => {
              done();
              tell("questions");
            },
          },
        )
      }
      onVote={(question) =>
        vote.mutate(
          { id: question.id, voted: !question.voted },
          { onSuccess: () => tell("questions") },
        )
      }
    />
  );
}

/** The Bible, chat and the question box, one at a time, for a guest. The Bible stays
 * loaded, so it keeps following the leader. */
function GuestTools({
  token,
  pass,
  identity,
  passage,
}: {
  token: string;
  pass: GuestPass;
  identity: string;
  passage: string | null;
}) {
  const [tab, setTab] = useState<"bible" | "chat" | "questions">("bible");
  const { onStage, choosing, setChoosing } = useSharedScripture();
  return (
    <div
      className="flex flex-col gap-3"
      data-reading={readingLayout(onStage, tab === "bible", choosing)}
    >
      <div role="tablist" aria-label="Session tools" className="grid grid-cols-3 gap-1">
        {(
          [
            ["bible", "Bible"],
            ["chat", "Chat"],
            ["questions", "Q&A"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              // Phones: the Bible tab folds away under a shared passage. Tap to unfold it.
              if (id === "bible" && tab === id && onStage) setChoosing(!choosing);
              else setTab(id);
            }}
            className={cn(
              "h-10 rounded-input text-small font-semibold",
              tab === id ? "bg-chip text-text" : "text-text-2 hover:bg-panel hover:text-text",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "bible"} className="emmaus-room-tool">
        <BiblePanel initialReference={passage} />
      </div>
      <div hidden={tab !== "chat"}>
        <GuestChat token={token} pass={pass} identity={identity} />
      </div>
      <div hidden={tab !== "questions"}>
        <GuestQuestions token={token} pass={pass} />
      </div>
    </div>
  );
}

function GuestChat({
  token,
  pass,
  identity,
}: {
  token: string;
  pass: GuestPass;
  identity: string;
}) {
  const chat = useGuestChat(token, pass);
  const send = useGuestSendChat(token, pass);
  const tell = useRefreshFromRoom(token);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const messages = chat.data ?? [];

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  function submit() {
    const body = draft.trim();
    if (!body || send.isPending) return;
    send.mutate(body, {
      onSuccess: () => {
        setDraft("");
        tell("chat");
      },
    });
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <Card className="flex min-h-0 flex-col gap-3">
      <CardEyebrow>Chat</CardEyebrow>
      <ol
        ref={listRef}
        aria-live="polite"
        className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto"
      >
        {messages.length === 0 && chat.isSuccess && (
          <li className="text-small text-text-2">No messages yet.</li>
        )}
        {messages.map((message) => {
          const mine = message.profileId === identity;
          return (
            <li
              key={message.id}
              className={cn("flex flex-col", mine ? "items-end" : "items-start")}
            >
              <span className="flex gap-2 px-1 text-label text-text-2">
                <span className="font-semibold text-text">
                  {mine ? "You" : message.displayName}
                </span>
                <time dateTime={message.createdAt}>
                  {clock.format(new Date(message.createdAt))}
                </time>
              </span>
              <p
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap break-words rounded-card px-3 py-2 text-small",
                  mine ? "bg-chip" : "bg-panel",
                )}
              >
                {message.body}
              </p>
            </li>
          );
        })}
      </ol>
      {chat.isError && <ErrorText>{chat.error.message}</ErrorText>}
      <form
        className="flex items-end gap-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="guest-chat">
          Message
        </label>
        <textarea
          id="guest-chat"
          rows={1}
          maxLength={500}
          placeholder="Write a message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKey}
          className="min-h-11 flex-1 resize-none rounded-input border border-line bg-surface px-3 py-2.5 text-body"
        />
        <Button type="submit" disabled={send.isPending || !draft.trim()}>
          Send
        </Button>
      </form>
      {send.isError && <ErrorText>{send.error.message}</ErrorText>}
    </Card>
  );
}

function GuestHands({
  token,
  pass,
  identity,
}: {
  token: string;
  pass: GuestPass;
  identity: string;
}) {
  const hands = useGuestHands(token, pass);
  return <HandsQueue hands={hands.data ?? []} myId={identity} />;
}

function GuestHandButton({
  token,
  pass,
  identity,
}: {
  token: string;
  pass: GuestPass;
  identity: string;
}) {
  const hands = useGuestHands(token, pass);
  const setHand = useGuestSetHand(token, pass);
  const tell = useRefreshFromRoom(token);
  const up = hands.data?.some((hand) => hand.profileId === identity) ?? false;
  return (
    <Button
      size="sm"
      variant={up ? "primary" : "secondary"}
      aria-pressed={up}
      disabled={setHand.isPending}
      onClick={() => setHand.mutate(!up, { onSuccess: () => tell("hands") })}
    >
      <Hand size={16} aria-hidden />
      <span className="max-sm:sr-only">{up ? "Lower hand" : "Raise hand"}</span>
    </Button>
  );
}

/** Watches how the guest left the room, so a host's removal reads as such. */
function DisconnectWatcher({ onLeft }: { onLeft: (removed: boolean) => void }) {
  const room = useRoomContext();
  useEffect(() => {
    function handle(reason?: DisconnectReason) {
      onLeft(reason === DisconnectReason.PARTICIPANT_REMOVED);
    }
    room.on("disconnected", handle);
    return () => {
      room.off("disconnected", handle);
    };
  }, [room, onLeft]);
  return null;
}

/** The room for a guest: video or voice, raised hands by name, the Bible, chat
 * and questions. No quiz or leader tools: those are for church members. */
export function GuestRoom({ token, preview, pass, join, onLeft }: GuestRoomProps) {
  const { session, church } = preview;
  const [failure, setFailure] = useState<string | null>(null);
  const [deviceNote, setDeviceNote] = useState(false);
  const onError = useCallback((error: Error) => {
    if (isDeviceError(error)) setDeviceNote(true);
    else setFailure("We could not connect you. Check your internet connection and try again.");
  }, []);
  const bible = useMemo<BibleSource>(
    () => ({
      key: `guest-${pass.guestId}`,
      get: (path) => guestFetch(token, pass, path),
    }),
    [token, pass],
  );

  if (failure) {
    return (
      <main className="mx-auto max-w-md px-5 py-16">
        <Card className="flex flex-col gap-3">
          <p className="font-display text-title">The room did not open</p>
          <p className="text-body text-text-2">{failure}</p>
          <Button onClick={() => setFailure(null)}>Try again</Button>
        </Card>
      </main>
    );
  }

  return (
    <LiveKitRoom
      serverUrl={join.url}
      token={join.token}
      connect
      options={ROOM_OPTIONS}
      audio={false}
      video={false}
      onError={onError}
      data-lk-theme="default"
      className="emmaus-room h-dvh"
    >
      <DisconnectWatcher onLeft={onLeft} />
      <BibleSourceContext value={bible}>
        <SharedScriptureProvider sessionId={session.id} guest={{ token, pass }}>
          <div className="flex h-full flex-col">
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 text-text">
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate font-display text-title text-text">{session.title}</p>
                <p className="truncate text-small text-text-2">
                  {church.name} · you are a guest as {pass.displayName}
                </p>
              </div>
              <SpeakerVolumeButton />
              <GuestHandButton token={token} pass={pass} identity={join.identity} />
              <Badge>Guest</Badge>
            </header>
            {deviceNote && <DeviceNote onClose={() => setDeviceNote(false)} />}
            <div className={cn("emmaus-room-body")}>
              <RoomStage kind={session.kind}>
                <GuestHands token={token} pass={pass} identity={join.identity} />
                <ScriptureStage />
                <RoomStartAudio />
              </RoomStage>
              <aside className="relative z-10 min-h-0 overflow-y-auto border-t border-line bg-bg p-3 text-text lg:border-l lg:border-t-0">
                <div className="mb-3 empty:hidden">
                  <ScreenNotice kind={session.kind} />
                </div>
                <GuestTools
                  token={token}
                  pass={pass}
                  identity={join.identity}
                  passage={session.passage}
                />
              </aside>
            </div>
          </div>
        </SharedScriptureProvider>
      </BibleSourceContext>
    </LiveKitRoom>
  );
}
