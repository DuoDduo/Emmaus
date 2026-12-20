/*
  Class names shared by the home page sections (light theme, follows the
  theme toggle). Contrast: Ink on Paper 15:1, Muted on Paper 6.5:1,
  White on Forest 11.5:1, Night on Lime 12.5:1.
*/

/** A full-width section on the page background. */
export const SECTION = "bg-bg text-text";
/** The alternate, slightly darker band, for rhythm between sections. */
export const SECTION_ALT = "bg-panel text-text";
/** A card on either section. */
export const CARD = "rounded-card border border-line bg-surface";
export const MUTED = "text-text-2";
/** Small capital label above a card title. */
export const KICKER = "text-label font-semibold uppercase text-action";

const BUTTON = "inline-flex h-12 items-center gap-2 rounded-pill px-6 font-semibold no-underline";
/** The main call to action: White on Forest. */
export const PRIMARY_BUTTON = `${BUTTON} bg-action text-on-action hover:bg-action-hover`;
/** The quieter second button. */
export const GHOST_BUTTON = `${BUTTON} border border-line text-text hover:bg-panel`;

/** Centred section heading, in the display serif. */
export const SECTION_TITLE =
  "mx-auto max-w-4xl text-center font-display text-[2.25rem] font-semibold " +
  "leading-tight sm:text-[3rem]";

/**
 * The italic phrase inside a heading, underlined with a lime marker stroke.
 * The text keeps its own colour; the marker sits behind it (never lime text on paper).
 */
export const ACCENT =
  "font-normal italic [background:linear-gradient(transparent_62%,var(--role-highlight)_62%)] " +
  "[box-decoration-break:clone] px-1";
