"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

interface ConfirmButtonProps {
  /** What the button says before it is pressed, e.g. "Remove". */
  children: ReactNode;
  /** The question shown in its place, e.g. "Remove this note?". */
  question: string;
  /** The button that carries it out, e.g. "Yes, remove". */
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  /** For an icon-only button. */
  "aria-label"?: string;
  className?: string;
}

/**
 * A destructive action that asks first, in place: the button turns into the
 * question with "Yes" and "Cancel", so nothing is lost to a slip of the finger.
 */
export function ConfirmButton({
  children,
  question,
  confirmLabel,
  onConfirm,
  disabled,
  className,
  ...rest
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  const yes = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) yes.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled}
        aria-label={rest["aria-label"]}
        className={className}
        onClick={() => setAsking(true)}
      >
        {children}
      </Button>
    );
  }

  return (
    <span
      role="group"
      aria-label={question}
      className={cn("inline-flex flex-wrap items-center gap-2", className)}
      onKeyDown={(event) => event.key === "Escape" && setAsking(false)}
    >
      <span className="text-small font-semibold text-text">{question}</span>
      <Button
        ref={yes}
        size="sm"
        variant="danger"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  );
}
