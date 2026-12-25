import { scriptureLines } from "@emmaus/shared";

export function ScriptureText({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-4 font-display text-scripture leading-loose text-text">
      {scriptureLines(text).map((line, i) => (
        <p key={i} data-line className="whitespace-pre-line">
          {line.number && (
            <sup className="mr-2 font-sans text-small font-semibold text-text-2">
              {line.number}
            </sup>
          )}
          {line.text}
        </p>
      ))}
    </div>
  );
}
