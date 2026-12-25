"use client";

import { adjacentChapter, passagePosition, passageReference } from "@emmaus/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useSharedScripture } from "../shared-scripture";
import { useScriptureStepper } from "../use-scripture-stepper";

/** Leaders move the room to the passage before or after, without leaving the page. `run`
 * sends it and says so when it fails. */
export function LiveScriptureNavigation({
  busy,
  run,
}: {
  busy: boolean;
  run: (action: () => Promise<void>) => void;
}) {
  const scripture = useSharedScripture();
  const stepper = useScriptureStepper(scripture.translation);
  const position = passagePosition(scripture.showing ?? "");
  if (!position) return null;
  const mode = position.end ? "range" : position.start ? "verse" : "chapter";
  const ends = {
    [-1]: !adjacentChapter(position, -1) && (position.start ?? 1) === 1,
    [1]: !position.start && !adjacentChapter(position, 1),
  };
  return (
    <>
      {([-1, 1] as const).map((direction) => (
        <Button
          key={direction}
          size="sm"
          variant="secondary"
          className="px-3"
          aria-label={direction === -1 ? "Previous passage" : "Next passage"}
          disabled={busy || stepper.busy || ends[direction]}
          onClick={() =>
            run(async () => {
              const next = await stepper.step(position, mode, direction);
              if (next) await scripture.show(passageReference(next), scripture.translation ?? "");
            })
          }
        >
          {direction === -1 ? <ChevronLeft size={18} aria-hidden /> : "Next"}
          {direction === 1 && <ChevronRight size={18} aria-hidden />}
        </Button>
      ))}
      {stepper.error && <ErrorText>{stepper.error}</ErrorText>}
    </>
  );
}
