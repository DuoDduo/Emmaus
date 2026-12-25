"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useBiblePassage, useChosenTranslation, useTranslationName } from "../bible-api";
import { useSharedScripture } from "../shared-scripture";
import { useIsLeader } from "../use-is-leader";
import { ScriptureNavigation } from "./scripture-navigation";
import { ScriptureText } from "./scripture-text";
import { TranslationSelect } from "./translation-select";

export function BiblePanel({ initialReference }: { initialReference: string | null }) {
  const isLeader = useIsLeader();
  const scripture = useSharedScripture();
  const [chosen] = useChosenTranslation();
  const [reference, setReference] = useState(initialReference ?? "");
  const [draft, setDraft] = useState("");
  const [personal, setPersonal] = useState(false);
  const [applying, setApplying] = useState(false);
  const [translationError, setTranslationError] = useState<string>();
  const shared = personal ? null : scripture.viewing;
  const following = !!shared;
  const reading = shared ? shared.reference : reference;
  const passage = useBiblePassage(reading, shared?.translation);
  const name = useTranslationName(passage.data?.bibleId);
  useEffect(() => {
    if (scripture.showing) setReference(scripture.showing);
  }, [scripture.showing]);
  function read(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setReference(draft.trim());
    setPersonal(true);
    setDraft("");
  }
  const ownReading = (
    <form onSubmit={read} role="search" className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Input
          label={isLeader ? "Read privately" : "Jump to reference"}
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
  );
  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <CardEyebrow>{isLeader ? "Scripture presenter" : "Bible reader"}</CardEyebrow>
      {!isLeader && ownReading}
      {isLeader && (
        <>
          <ScriptureNavigation
            reference={scripture.showing}
            translation={chosen}
            presenting={!!scripture.showing}
            onPresent={scripture.show}
            onStop={scripture.stop}
          />
          <TranslationSelect />
          {scripture.showing && chosen !== (scripture.translation ?? "") && (
            <Button
              variant="secondary"
              disabled={applying}
              onClick={() => {
                if (!scripture.showing) return;
                setApplying(true);
                setTranslationError(undefined);
                void scripture
                  .show(scripture.showing, chosen)
                  .catch(() => {
                    setTranslationError("Could not update the shared translation.");
                  })
                  .finally(() => setApplying(false));
              }}
            >
              Apply translation to shared passage
            </Button>
          )}
          {translationError && <ErrorText>{translationError}</ErrorText>}
        </>
      )}
      {following && (
        <p role="status" className="text-small text-text-2">
          Following the shared passage
        </p>
      )}
      {!isLeader && !following && <TranslationSelect />}
      <h2 className="font-display text-h2" aria-live="polite">
        {reading || "Choose a passage"}
      </h2>
      {name && <p className="text-small text-text-2">{name}</p>}
      {passage.isLoading && <LoadingText />}
      {passage.isError && <ErrorText>{passage.error.message}</ErrorText>}
      {passage.data && (
        <div className="flex flex-col gap-3">
          <ScriptureText text={passage.data.text} />
          {passage.data.copyright && (
            <p className="text-small text-text-2">{passage.data.copyright}</p>
          )}
        </div>
      )}
      {isLeader && ownReading}
      {scripture.showing && personal && (
        <Button variant="secondary" onClick={() => setPersonal(false)}>
          Return to shared passage
        </Button>
      )}
      {scripture.showing && scripture.hidden && (
        <Button variant="secondary" onClick={() => scripture.setHidden(false)}>
          Show Scripture on stage
        </Button>
      )}
    </Card>
  );
}
