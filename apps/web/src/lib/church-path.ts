/** Where a church page lives in the web app: /c/{slug}/{path}. */
export function churchHref(slug: string, path = ""): string {
  const base = `/c/${encodeURIComponent(slug)}`;
  return path ? `${base}/${path.replace(/^\//, "")}` : base;
}

/** Where a church's data lives in the API: /orgs/{slug}{path}. */
export function churchApi(slug: string, path = ""): string {
  return `/orgs/${encodeURIComponent(slug)}${path}`;
}

const HERE = "https://emmaus.invalid";

/**
 * Only same-site paths are allowed as a "come back here" target after sign-in. The browser's
 * own reading decides, as it takes "/\site.com" and "/<tab>/site.com" for another website.
 */
export function safeNext(next: string | null | undefined, fallback = "/churches"): string {
  if (!next?.startsWith("/")) return fallback;
  try {
    const { origin, pathname, search, hash } = new URL(next, HERE);
    if (origin !== HERE || pathname.startsWith("//")) return fallback;
    return pathname + search + hash;
  } catch {
    return fallback;
  }
}
