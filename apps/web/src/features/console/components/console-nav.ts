export type ConsoleView =
  | "overview"
  | "support"
  | "errors"
  | "churches"
  | "people"
  | "applications"
  | "staff"
  | "activity"
  | "system";

export const VIEWS: { id: ConsoleView; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "support", label: "Support inbox" },
  { id: "errors", label: "Errors" },
  { id: "churches", label: "Churches" },
  { id: "people", label: "People" },
  { id: "applications", label: "Applications" },
  { id: "staff", label: "Staff and teams" },
  { id: "activity", label: "Activity log" },
  { id: "system", label: "System" },
];

export const isView = (value: string | null): value is ConsoleView =>
  VIEWS.some((view) => view.id === value);

/** The address of a console page, e.g. consoleHref("support", id). */
export function consoleHref(view: ConsoleView, id?: string): string {
  const query = new URLSearchParams({ view });
  if (id) query.set("id", id);
  return `/platform?${query}`;
}
