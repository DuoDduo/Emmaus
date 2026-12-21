/** A quiet loading line, announced politely to screen readers. */
export function LoadingText({ children = "Loading…" }: { children?: string }) {
  return (
    <p role="status" aria-live="polite" className="text-body text-text-2">
      {children}
    </p>
  );
}

const BAR = "animate-pulse rounded-pill bg-chip motion-reduce:animate-none";

/**
 * Grey placeholder rows in the shape of the list that is loading, so the page
 * does not jump when it arrives. Still (no pulse) for reduced-motion users.
 */
export function LoadingRows({ rows = 3, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className="flex h-20 flex-col justify-center gap-2 rounded-card border border-line px-5"
        >
          <span className={`h-3 w-1/4 ${BAR}`} />
          <span className={`h-4 w-1/2 ${BAR}`} />
        </div>
      ))}
    </div>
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
