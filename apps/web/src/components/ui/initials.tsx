import { cn } from "@/lib/cn";

/** "Ada Sample" -> "AS"; first and last word only. */
export function initialsOf(name: string | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const letters = words.length > 1 ? [words[0]![0], words[words.length - 1]![0]] : [words[0]![0]];
  return letters.join("").toUpperCase();
}

/** A person's initials in a circle, for lists of people. Their name is written beside it, so
 * screen readers skip this. */
export function Initials({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-pill bg-chip",
        "text-small font-semibold text-text",
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
