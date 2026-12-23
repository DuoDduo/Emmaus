import { createContext, useContext, type ReactNode } from "react";

const ChurchSlugContext = createContext<string | null>(null);

export function ChurchSlugProvider({ slug, children }: { slug: string; children: ReactNode }) {
  return <ChurchSlugContext.Provider value={slug}>{children}</ChurchSlugContext.Provider>;
}

/**
 * The church this screen belongs to. Screens must use this and not useLocalSearchParams:
 * the router gives the address's [slug] to the first tab only, not to the others.
 */
export function useChurchSlug(): string {
  const slug = useContext(ChurchSlugContext);
  if (!slug) throw new Error("useChurchSlug must be used inside a church (app/c/[slug])");
  return slug;
}
