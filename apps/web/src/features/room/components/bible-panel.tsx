"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage, useChosenTranslation, useTranslationName } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useIsLeader } from "../use-is-leader";
import { ScriptureNavigation } from "./scripture-navigation";
import { ScriptureText } from "./scripture-text";
import { TranslationSelect } from "./translation-select";

/** The room's Bible tab. A shared passage is read on the main screen, never twice, so this
 * is where leaders choose what to show and where anyone looks something up for themselves. */
export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  return (
    <Card className="flex min-w-0 flex-col gap-4 p-4">
      {isLeader ? (
        <ScriptureNavigation initial={initialReference}>
          {(reference) => <Preview reference={reference} />}
        </ScriptureNavigation>
      ) : (
        <Reader initial={initialReference} />
      )}
    </Card>
  );
}

/** What a leader has chosen, unless everyone is already looking at it. */
function Preview({ reference }: { reference: string }) {
  const { showing, onStage, translation } = useSharedScripture();
  const [chosen] = useChosenTranslation();
  if (onStage && showing === reference && (translation ?? "") === chosen) return null;
  return <Passage reference={reference} note="Only you see this" />;
}

/** Members and guests: any passage, just for them. */
function Reader({ initial }: { initial: string | null }) {
  const { showing, viewing, onStage, hidden, follow, shownBy } = useSharedScripture();
  const [draft, setDraft] = useState("");
  const [own, setOwn] = useState<string | null>(null);
  // After a leader stops showing a passage, it stays here to read on.
  const [last, setLast] = useState(initial ?? "");
  useEffect(() => {
    if (showing) setLast(showing);
  }, [showing]);
  const tucked = hidden && !own ? viewing : null;

  function read(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setOwn(draft.trim());
    setDraft("");
  }

  return (
    <>
      {showing && (own || hidden) && (
        <Button
          onClick={() => {
            setOwn(null);
            follow();
          }}
        >
          Back to {showing}
        </Button>
      )}
      <form onSubmit={read} role="search" className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label="Find a passage"
            hint="Only you see it."
            type="search"
            placeholder="Luke 24:13-35"
            autoComplete="off"
            enterKeyHint="go"
            maxLength={60}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" className="h-12" disabled={!draft.trim()}>
          Go
        </Button>
      </form>
      {onStage && !own ? (
        <p className="text-small text-text-2">
          {shownBy ?? "A leader"} is showing {showing} on the main screen.
        </p>
      ) : (
        <>
          {!tucked && <TranslationSelect />}
          <Passage
            reference={own ?? tucked?.reference ?? last}
            translation={tucked?.translation}
          />
        </>
      )}
    </>
  );
}

function Passage({
  reference,
  translation,
  note,
}: {
  reference: string;
  translation?: string;
  note?: string;
}) {
  const passage = useBiblePassage(reference, translation);
  const name = useTranslationName(passage.data?.bibleId);
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-title" aria-live="polite">
          {reference || "Choose a passage"}
        </h2>
        <p className="text-small text-text-2">{[name, note].filter(Boolean).join(" · ")}</p>
      </div>
      {passage.isLoading && <LoadingText />}
      {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
      {passage.data && (
        <>
          <ScriptureText text={passage.data.text} />
          {passage.data.copyright && (
            <p className="text-small text-text-2">{passage.data.copyright}</p>
          )}
        </>
      )}
    </section>
  );
}
