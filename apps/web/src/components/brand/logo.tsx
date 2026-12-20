/**
 * "The Burning Road": two paths meeting in a flame, with a light between
 * them (Luke 24:32). Geometry is from the brand handoff; the light is lime.
 *
 * The strokes use the logo-ink role, so the logo turns light in dark mode.
 * The final logo pick is still open: to change it, replace SYMBOL_PATHS
 * and the circle below.
 */

const SYMBOL_PATHS = [
  "M16 58 C10 44 26 36 24 24 C23 16 27 10 32 5",
  "M48 58 C54 44 38 36 40 24 C41 16 37 10 32 5",
];

/** Small sizes get thicker strokes and a bigger light, so the mark stays readable. */
function weightsFor(size: number) {
  if (size <= 16) return { stroke: 10, radius: 8 };
  if (size <= 32) return { stroke: 8, radius: 7 };
  if (size <= 64) return { stroke: 7, radius: 5.5 };
  return { stroke: 6, radius: 4.5 };
}

interface SymbolProps {
  size?: number;
  /** Give a title when the symbol stands alone; leave it out when text sits beside it. */
  title?: string;
}

export function EmmausSymbol({ size = 32, title }: SymbolProps) {
  const { stroke, radius } = weightsFor(size);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className="shrink-0 text-logo-ink"
    >
      {SYMBOL_PATHS.map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
      ))}
      {/* Lime alone is too faint on light pages, so the light keeps a thin ring
          in the logo's own colour (forest in light mode, moss in dark). */}
      <circle
        cx="32"
        cy="41"
        r={radius}
        fill="var(--role-accent)"
        stroke="currentColor"
        strokeWidth={stroke * 0.35}
      />
    </svg>
  );
}

/** Symbol plus the wordmark, always lowercase "emmaus" in Fraunces 600. */
export function EmmausLogo({ height = 28 }: { height?: number }) {
  return (
    <span role="img" aria-label="Emmaus" className="inline-flex items-center gap-2 text-logo-ink">
      <EmmausSymbol size={height} />
      <span
        aria-hidden
        className="font-display font-semibold leading-none tracking-tight"
        style={{ fontSize: height * 0.9 }}
      >
        emmaus
      </span>
    </span>
  );
}
