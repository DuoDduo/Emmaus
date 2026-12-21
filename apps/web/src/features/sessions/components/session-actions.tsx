"use client";

import type { Session } from "@emmaus/shared";
import { Check, Link2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useConfirm } from "@/components/ui/dialog-provider";
import { ErrorText } from "@/components/ui/spinner-text";
import { useCompleteSession, useDeleteSession, useShareLink } from "../api";

interface Props {
  session: Session;
  /** "sm" on schedule cards, "md" on the session's own page. */
  size?: "sm" | "md";
  /** Where to go once the session is deleted (the manage page goes back to the list). */
  onDeleted?: () => void;
}

type Copy = "idle" | "copied" | "failed";

/**
 * A leader's quick actions on a session: copy its share link, mark it complete,
 * or delete it. Finished sessions only offer delete.
 */
export function SessionActions({ session, size = "sm", onDeleted }: Props) {
  const confirm = useConfirm();
  const complete = useCompleteSession(session.id);
  const remove = useDeleteSession(session.id);
  const getLink = useShareLink(session.id);
  const [copy, setCopy] = useState<Copy>("idle");
  const [link, setLink] = useState<string>();
  const open = session.status === "scheduled" || session.status === "live";
  const busy = complete.isPending || remove.isPending;
  const error = complete.error ?? remove.error;

  async function handleShare() {
    try {
      const { url } = await getLink();
      setLink(url);
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch {
      // The link is still shown below so it can be copied by hand.
      setCopy("failed");
    }
  }

  async function handleComplete() {
    const ok = await confirm({
      title: "Mark this session as complete?",
      body:
        session.status === "live"
          ? "Everyone in the room is done, and it leaves the schedule."
          : "It leaves the schedule and its reminders are not sent.",
      confirmLabel: "Mark complete",
      cancelLabel: "Not yet",
    });
    if (ok) complete.mutate();
  }

  async function handleDelete() {
    const ok = await confirm({
      title: "Delete this session for good?",
      body:
        "Its registrations, reminders and quizzes go too. People with a reminder are told. " +
        "This cannot be undone.",
      confirmLabel: "Delete session",
      cancelLabel: "Keep it",
      danger: true,
    });
    if (ok) remove.mutate(undefined, { onSuccess: () => onDeleted?.() });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {open && (
          <Button variant="secondary" size={size} onClick={handleShare}>
            <Link2 size={16} aria-hidden />
            {copy === "copied" ? "Link copied" : "Share link"}
          </Button>
        )}
        {open && (
          <Button variant="ghost" size={size} onClick={handleComplete} disabled={busy}>
            <Check size={16} aria-hidden />
            Mark complete
          </Button>
        )}
        {session.status !== "live" && (
          <Button variant="ghost" size={size} onClick={handleDelete} disabled={busy}>
            <Trash2 size={16} aria-hidden />
            Delete
          </Button>
        )}
      </div>
      {link && (
        <p className="break-all text-small text-text-2">
          {copy === "failed" ? "Copy this link: " : "Anyone with this link can join: "}
          <span className="font-mono text-text">{link}</span>
        </p>
      )}
      {error && <ErrorText>{error.message}</ErrorText>}
    </div>
  );
}
