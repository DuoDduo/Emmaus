"use client";

import { BookOpen, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { useBiblePassage, useTranslationName } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useFollowScroll } from "../use-follow-scroll";
import { useIsLeader } from "../use-is-leader";
import { LiveScriptureNavigation } from "./live-scripture-navigation";
import { ScriptureText } from "./scripture-text";

/**
 * The passage a leader is showing, over the video, so nobody has to find the Bible tab.
 * Everyone reads it in the presenter's translation. Everyone can tuck it away to see faces
 * again and bring it back with one tap. Any leader can stop showing it for everyone, and
 * the one who showed it also sees how many screens have it. Their scrolling moves everyone
 * who follows; anyone can stop following and come back.
 * Must be inside <SharedScriptureProvider>.
 */
export function ScriptureStage() {
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const { viewing } = scripture;
  const passage = useBiblePassage(viewing?.reference ?? "", viewing?.translation);
  const scroll = useFollowScroll(!!passage.data && !scripture.hidden);
  const translationName = useTranslationName(passage.data?.bibleId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  if (!scripture.showing || !viewing) return null;
  const title = passage.data?.reference || viewing.reference;

  if (scripture.hidden) {
    return (
      <button
        type="button"
        onClick={() => scripture.setHidden(false)}
        className={cn(
          "absolute left-3 top-3 z-20 flex max-w-[calc(100%-1.5rem)] items-center gap-2",
          "rounded-pill border border-line bg-surface px-3 py-2 text-small font-semibold",
          "text-text shadow-md hover:bg-panel",
        )}
      >
        <BookOpen size={16} aria-hidden className="shrink-0" />
        <span className="truncate">{title}</span>
        <span className="shrink-0 text-text-2">Show</span>
      </button>
    );
  }

  async function run(action: () => Promise<void>) {
    setSending(true);
    setError(undefined);
    try {
      await action();
    } catch {
      setError("The room did not get that. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const status =
    scripture.total === 0
      ? "Nobody else is here yet"
      : `On ${scripture.seen} of ${scripture.total} screens`;
  const heading =
    scripture.shownBy === null
      ? `You're showing everyone · ${status}`
      : `${scripture.shownBy} is showing${isLeader ? " everyone" : ""}`;

  return (
    <section
      aria-label={`Scripture: ${title}`}
      aria-live="polite"
      className="absolute inset-2 z-20 flex justify-center sm:inset-4"
    >
      <div
        className={cn(
          "flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-card border",
          "border-line bg-surface text-text shadow-lg",
        )}
      >
        <header className="flex items-start gap-3 border-b border-line px-4 py-3">
          <BookOpen size={20} aria-hidden className="mt-1 shrink-0 text-text-2" />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-label font-semibold uppercase text-text-2">{heading}</p>
            <h2 className="font-display text-title text-text sm:text-h2">
              {title}
              {translationName && (
                <span className="ml-2 align-middle text-small font-semibold text-text-2">
                  {translationName}
                </span>
              )}
            </h2>
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            {isLeader && (
              <Button
                size="sm"
                variant="secondary"
                disabled={sending}
                onClick={() => void run(scripture.stop)}
              >
                Stop showing
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => scripture.setHidden(true)}
              aria-label="Hide the passage to see the video"
            >
              <ChevronDown size={18} aria-hidden />
              <span className="hidden sm:inline">Hide</span>
            </Button>
          </div>
        </header>
        {!scripture.presenting && (
          <FollowBar
            canPresent={isLeader}
            busy={sending}
            onPresent={() =>
              void run(() => scripture.show(viewing.reference, viewing.translation ?? ""))
            }
          />
        )}
        <div {...scroll} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {passage.isLoading && <LoadingText />}
          {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
          {passage.data && (
            <>
              <ScriptureText text={passage.data.text} />
              {passage.data.copyright && (
                <p className="mt-3 text-small text-text-2">{passage.data.copyright}</p>
              )}
            </>
          )}
        </div>
        {isLeader && (
          <footer className="border-t border-line px-4 py-3">
            <LiveScriptureNavigation />
          </footer>
        )}
        {error && (
          <div className="border-t border-line px-4 py-2">
            <ErrorText>{error}</ErrorText>
          </div>
        )}
      </div>
    </section>
  );
}

/** Whether this screen moves with the presenter, and the way in and out of it. */
function FollowBar({
  canPresent,
  busy,
  onPresent,
}: {
  canPresent: boolean;
  busy: boolean;
  onPresent: () => void;
}) {
  const { following, follow, stopFollowing, shownBy, showing, viewing } = useSharedScripture();
  const who = shownBy === "A leader" ? "the leader" : shownBy;
  const movedOn = !following && showing !== viewing?.reference;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line",
        "px-4 py-2",
        !following && "bg-chip",
      )}
    >
      <p className="min-w-0 text-small text-text-2">
        {following
          ? `Moving with ${who}`
          : movedOn
            ? `Reading on your own. Now showing ${showing}.`
            : "Reading on your own."}
      </p>
      <div className="flex flex-wrap gap-2">
        {canPresent && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onPresent}>
            Present from here
          </Button>
        )}
        {following ? (
          <Button size="sm" variant="secondary" onClick={stopFollowing}>
            Stop following
          </Button>
        ) : (
          <Button size="sm" onClick={follow}>
            Follow {who}
          </Button>
        )}
      </div>
    </div>
  );
}
