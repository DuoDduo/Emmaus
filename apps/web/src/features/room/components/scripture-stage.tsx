"use client";

import { BookOpen, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { useBiblePassage, usePassageAhead, useTranslationName } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useFollowScroll } from "../use-follow-scroll";
import { useIsLeader } from "../use-is-leader";
import { LiveScriptureNavigation } from "./live-scripture-navigation";
import { ScriptureText } from "./scripture-text";

/**
 * The passage a leader is showing, over the video, so nobody has to find the Bible tab. On a
 * phone it also takes the Bible tab's space (see `data-reading` in globals.css).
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
  usePassageAhead(viewing?.reference, viewing?.translation);
  const translationName = useTranslationName(passage.data?.bibleId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  if (!scripture.showing || !viewing) return null;
  const title = passage.data?.reference || viewing.reference;
  const who = scripture.shownBy === "A leader" ? "the leader" : scripture.shownBy;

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

  const status = [
    scripture.presenting
      ? scripture.total === 0
        ? "Nobody else is here yet"
        : `On ${scripture.seen} of ${scripture.total} screens`
      : scripture.following
        ? `Following ${who}`
        : scripture.showing === viewing.reference
          ? "Reading on your own"
          : `Now showing ${scripture.showing}`,
    translationName,
  ];

  return (
    <section
      aria-label={`Scripture: ${title}`}
      aria-live="polite"
      className="absolute inset-0 z-20 flex justify-center lg:inset-4"
    >
      <div
        className={cn(
          "flex max-h-full w-full max-w-3xl flex-col overflow-hidden bg-surface text-text",
          "lg:rounded-card lg:border lg:border-line lg:shadow-lg",
        )}
      >
        {/* One slim row, so the words get the space. */}
        <header className="flex shrink-0 items-center gap-1 border-b border-line py-1 pl-4 pr-1">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-title leading-tight">{title}</h2>
            <p className="truncate text-label text-text-2">{status.filter(Boolean).join(" · ")}</p>
          </div>
          {!scripture.presenting && (
            <Button
              size="sm"
              variant={scripture.following ? "ghost" : "primary"}
              className="shrink-0 px-3"
              onClick={scripture.following ? scripture.stopFollowing : scripture.follow}
            >
              {scripture.following ? "Stop following" : "Follow"}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0 px-2"
            onClick={() => scripture.setHidden(true)}
            aria-label="Hide the passage to see the video"
          >
            <ChevronDown size={20} aria-hidden />
          </Button>
        </header>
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
          <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line p-2">
            {/* Moving the room on is for whoever is leading it now; one tap takes over. */}
            {scripture.presenting ? (
              <>
                <LiveScriptureNavigation busy={sending} run={(action) => void run(action)} />
                {/* Wide screens have the Bible tab beside the passage. */}
                <Button
                  size="sm"
                  variant="secondary"
                  className="px-3 lg:hidden"
                  aria-expanded={scripture.choosing}
                  onClick={() => scripture.setChoosing(!scripture.choosing)}
                >
                  Change
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                className="px-3"
                disabled={sending}
                onClick={() =>
                  void run(() => scripture.show(viewing.reference, viewing.translation ?? ""))
                }
              >
                Lead from here
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto px-3"
              aria-label="Stop showing the passage to everyone"
              disabled={sending}
              onClick={() => void run(scripture.stop)}
            >
              Stop
            </Button>
            {error && <ErrorText>{error}</ErrorText>}
          </footer>
        )}
      </div>
    </section>
  );
}
