"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { useUndoableRemove } from "@/components/ui/undo";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChat, useDeleteChat, useSendChat } from "../room-api";
import { useIsLeader } from "../use-is-leader";
import { useRoomMessages } from "../use-room-messages";

const REMOVE_LINK = "ml-1 text-small font-semibold text-text-2 underline-offset-4 hover:underline";

/** Room chat. Saved on the server (rate-limited there); others reload when told. */
export function ChatPanel({ sessionId }: { sessionId: string }) {
  const isLeader = useIsLeader();
  const chat = useChat(sessionId);
  const send = useSendChat(sessionId);
  const remove = useDeleteChat(sessionId);
  const undo = useUndoableRemove();
  const { broadcast } = useRoomMessages();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat.data?.length]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    send.mutate(body, {
      onSuccess: () => {
        setDraft("");
        broadcast({ type: "room.refresh", what: "chat" });
      },
    });
  }

  const visible = (chat.data ?? []).filter((message) => !undo.hidden.has(message.id));

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Chat</CardEyebrow>
      <ol
        ref={listRef}
        className="flex max-h-[45dvh] flex-col gap-2 overflow-y-auto"
        aria-live="polite"
      >
        {visible.length === 0 && chat.isSuccess && (
          <li className="text-small text-text-2">No messages yet.</li>
        )}
        {visible.map((message) => (
          <li key={message.id} className="text-small">
            <strong>{message.displayName}</strong> <span>{message.body}</span>
            {isLeader && (
              <button
                type="button"
                className={REMOVE_LINK}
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
          </li>
        ))}
      </ol>
      {chat.isError && <ErrorText>{chat.error.message}</ErrorText>}
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <Input
          label="Message"
          maxLength={500}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={send.isPending || !draft.trim()}>
          Send
        </Button>
      </form>
      {send.isError && <ErrorText>{send.error.message}</ErrorText>}
    </Card>
  );
}
