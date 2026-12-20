/** Where a church page lives in the web app: /c/{slug}/{path}. */
export function churchHref(slug: string, path = ""): string {
  const base = `/c/${encodeURIComponent(slug)}`;
  return path ? `${base}/${path.replace(/^\//, "")}` : base;
}

/** Where a church's data lives in the API: /orgs/{slug}{path}. */
export function churchApi(slug: string, path = ""): string {
  return `/orgs/${encodeURIComponent(slug)}${path}`;
}

/** Only same-site paths are allowed as a "come back here" target after sign-in. */
export function safeNext(next: string | null | undefined, fallback = "/churches"): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
