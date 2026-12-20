/** A quiet loading line, announced politely to screen readers. */
export function LoadingText({ children = "Loading…" }: { children?: string }) {
  return (
    <p role="status" aria-live="polite" className="text-body text-text-2">
      {children}
    </p>
  );
}

/** An error line, announced straight away. */
export function ErrorText({ children }: { children: string }) {
  return (
    <p role="alert" className="text-body text-error">
      {children}
    </p>
  );
}
