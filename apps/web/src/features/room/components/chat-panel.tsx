"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button, Card, CardEyebrow } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { cn } from "@/lib/cn";
import { useChat, useDeleteChat, useSendChat } from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";

const MAX_LENGTH = 500;
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const REMOVE_LINK = "text-label font-semibold text-text-2 underline-offset-4 hover:underline";

/**
 * The room's chat. Messages are saved on the server (and rate-limited there), so people
 * who join late see what was said. Everyone else reloads at once when told over the
 * room's data channel, and every few seconds anyway.
 */
export function ChatPanel({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  const { data: me } = useMe();
  const chat = useChat(sessionId);
  const send = useSendChat(sessionId);
  const remove = useDeleteChat(sessionId);
  const undo = useUndoableRemove();
  const { broadcast } = useRoomMessages();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  const visible = (chat.data ?? []).filter((message) => !undo.hidden.has(message.id));

  // Keep the newest message in view as messages arrive.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [visible.length]);

  function submit() {
    const body = draft.trim();
    if (!body || send.isPending) return;
    send.mutate(body, {
      onSuccess: () => {
        setDraft("");
        broadcast({ type: "room.refresh", what: "chat" });
      },
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  // Enter sends; Shift+Enter starts a new line.
  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Chat</CardEyebrow>
      <ol
        ref={listRef}
        className="flex max-h-[45dvh] min-h-24 flex-col gap-2 overflow-y-auto pr-1"
        aria-live="polite"
        aria-label="Messages"
      >
        {chat.isPending && (
          <li>
            <LoadingText>Loading messages…</LoadingText>
          </li>
        )}
        {visible.length === 0 && chat.isSuccess && (
          <li className="text-small text-text-2">
            No messages yet. Say hello, or share a thought on the passage.
          </li>
        )}
        {visible.map((message) => {
          const mine = Boolean(me && message.profileId === me.id);
          return (
            <li
              key={message.id}
              className={cn("flex flex-col", mine ? "items-end" : "items-start")}
            >
              <span className="flex items-baseline gap-2 px-1 text-label text-text-2">
                <span className="font-semibold text-text">
                  {mine ? "You" : message.displayName}
                </span>
                <time dateTime={message.createdAt}>
                  {clock.format(new Date(message.createdAt))}
                </time>
                {isLeader && !mine && (
                  <button
                    type="button"
                    className={REMOVE_LINK}
                    aria-label={`Remove ${message.displayName}'s message`}
                    onClick={() =>
                      undo.remove(message.id, "Message removed", (restore) =>
                        remove.mutate(message.id, {
                          onSuccess: () => broadcast({ type: "room.refresh", what: "chat" }),
                          onError: restore,
                        }),
                      )
                    }
                  >
                    Remove
                  </button>
                )}
              </span>
              <p
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap break-words rounded-card px-3 py-2 text-small",
                  mine ? "bg-chip text-text" : "bg-panel text-text",
                )}
              >
                {message.body}
              </p>
            </li>
          );
        })}
      </ol>
      {chat.isError && <ErrorText>{chat.error.message}</ErrorText>}
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <label className="sr-only" htmlFor={`chat-${sessionId}`}>
          Message
        </label>
        <textarea
          id={`chat-${sessionId}`}
          rows={1}
          maxLength={MAX_LENGTH}
          placeholder="Write a message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKey}
          className={cn(
            "min-h-11 flex-1 resize-none rounded-input border border-line bg-surface px-3 py-2.5",
            "text-body text-text placeholder:text-text-2",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
          )}
        />
        <Button type="submit" disabled={send.isPending || !draft.trim()}>
          Send
        </Button>
      </form>
      {draft.length > MAX_LENGTH - 50 && (
        <p className="text-label text-text-2">{MAX_LENGTH - draft.length} characters left</p>
      )}
      {send.isError && <ErrorText>{send.error.message}</ErrorText>}
    </Card>
  );
}
