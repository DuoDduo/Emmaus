"use client";

import {
  adjacentChapter,
  passagePosition,
  passageReference,
  type NavigationMode,
} from "@emmaus/shared";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useSharedScripture } from "../shared-scripture";
import { useScriptureStepper } from "../use-scripture-stepper";

/** Leaders can advance the shared passage without closing the reading stage. */
export function LiveScriptureNavigation() {
  const scripture = useSharedScripture();
  const position = passagePosition(scripture.showing ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const stepper = useScriptureStepper(scripture.translation);
  if (!position) return null;
  const mode: NavigationMode = position.end ? "range" : position.start ? "verse" : "chapter";
  async function move(direction: 1 | -1) {
    if (!position || sending) return;
    setSending(true);
    setError(undefined);
    try {
      const next = await stepper.step(position, mode, direction);
      if (next) await scripture.show(passageReference(next), scripture.translation ?? "");
    } catch {
      setError("Could not update the room. Try again.");
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="secondary"
        disabled={sending || (!adjacentChapter(position, -1) && (position.start ?? 1) === 1)}
        onClick={() => void move(-1)}
      >
        Previous passage
      </Button>
      <Button
        size="sm"
        variant="secondary"
        disabled={sending || (!position.start && !adjacentChapter(position, 1))}
        onClick={() => void move(1)}
      >
        Next passage
      </Button>
      {(error || stepper.error) && <p role="alert">{error || stepper.error}</p>}
    </div>
  );
}
