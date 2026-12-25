/** How a phone shares its height while a passage is over the video: "full" when nothing else
 * is wanted, "split" next to chat or another tab. Styled in globals.css; wide screens have
 * room for both. */
export function readingLayout(
  onStage: boolean,
  bibleTab: boolean,
  choosing: boolean,
): "full" | "split" | undefined {
  if (!onStage || (bibleTab && choosing)) return undefined;
  return bibleTab ? "full" : "split";
}
