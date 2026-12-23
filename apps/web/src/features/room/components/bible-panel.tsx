"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage, useTranslationName } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useIsLeader } from "../use-is-leader";
import { ShownToEveryone } from "./shown-to-everyone";
import { TranslationSelect } from "./translation-select";

/**
 * The shared Bible. When a leader shows a passage, it goes on everyone's screen over the
 * video (see ScriptureStage) and this panel follows it too; each person's panel loads the
 * text from the API, which caches it. While a passage is shown, everyone reads it in the
 * presenter's translation. Members and guests can also read any passage they like, on
 * their own screen only. Any leader (pastor, admin, owner, leader) can show a passage
 * or stop one here, so an admin can run the scriptures while the pastor speaks.
 */
export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const [reference, setReference] = useState(initialReference ?? "");
  const [draft, setDraft] = useState("");
  // The shown passage comes in the presenter's translation; anything else in this reader's.
  const following = scripture.showing !== null && reference === scripture.showing;
  const passage = useBiblePassage(reference, following ? scripture.translation : undefined);
  const translationName = useTranslationName(passage.data?.bibleId);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string>();

  // Follow whatever a leader shows the room.
  useEffect(() => {
    if (scripture.showing) setReference(scripture.showing);
  }, [scripture.showing]);

  function readHere() {
    const next = draft.trim();
    if (!next) return;
    setReference(next);
    setDraft("");
  }

  async function showEveryone(event: FormEvent) {
    event.preventDefault();
    if (!isLeader) return readHere();
    const next = draft.trim();
    if (!next) return;
    setReference(next);
    setSending(true);
    setSendError(undefined);
    try {
      await scripture.show(next);
      setDraft("");
    } catch {
      setSendError("The passage did not reach the room. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  async function stopShowing() {
    setSending(true);
    setSendError(undefined);
    try {
      await scripture.stop();
    } catch {
      setSendError("The room did not get that. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Shared Bible</CardEyebrow>
      {following && scripture.shownBy !== null ? (
        <p className="text-small text-text-2">
          Reading in {scripture.shownBy}&apos;s translation
          {translationName ? ` (${translationName})` : ""} while they show it.
        </p>
      ) : (
        <TranslationSelect />
      )}
      <p className="font-display text-h2" aria-live="polite">
        {passage.data?.reference || reference || "No passage yet"}
      </p>

      {passage.isLoading && <LoadingText />}
      {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
      {passage.data && (
        <div className="flex flex-col gap-2">
          <p className="whitespace-pre-line font-display text-scripture text-text">
            {passage.data.text}
          </p>
          {passage.data.copyright && (
            <p className="text-small text-text-2">{passage.data.copyright}</p>
          )}
        </div>
      )}

      {!isLeader && scripture.showing && scripture.hidden && (
        <Button size="sm" variant="secondary" onClick={() => scripture.setHidden(false)}>
          Show it over the video again
        </Button>
      )}

      {scripture.showing && !following && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setReference(scripture.showing ?? "")}
        >
          Back to {scripture.showing}
        </Button>
      )}

      {!isLeader && (
        <form onSubmit={showEveryone} className="flex flex-col gap-2">
          <Input
            label="Read a passage"
            hint="Only you see this one."
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" variant="primary" size="sm" disabled={draft.trim().length < 2}>
            Read
          </Button>
        </form>
      )}

      {isLeader && (
        <form onSubmit={showEveryone} className="flex flex-col gap-2">
          <p className="text-small text-text-2">
            Pastors, admins and leaders can all show scripture, so one of you can run it while
            another preaches. Everyone reads it in the translation of whoever shows it.
          </p>
          {scripture.showing && (
            <>
              {scripture.shownBy === null ? (
                <ShownToEveryone
                  reference={scripture.showing}
                  seen={scripture.seen}
                  total={scripture.total}
                />
              ) : (
                <p role="status" className="rounded-input bg-chip px-3 py-2 text-small text-text">
                  {scripture.shownBy} is showing {scripture.showing}. Showing another passage takes
                  over from them.
                </p>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={sending}
                onClick={stopShowing}
              >
                Stop showing
              </Button>
            </>
          )}
          <Input
            label={scripture.showing ? "Show another passage" : "Go to passage"}
            placeholder="Luke 24:13-35"
            maxLength={60}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" variant="primary" size="sm" disabled={sending || !draft.trim()}>
            {sending ? "Sending…" : "Show everyone"}
          </Button>
          <Button variant="secondary" size="sm" disabled={!draft.trim()} onClick={readHere}>
            Only read it here
          </Button>
          {sendError && <ErrorText>{sendError}</ErrorText>}
        </form>
      )}
    </Card>
  );
}
