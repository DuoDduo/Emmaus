import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** Everything public may be indexed; signed-in areas and one-time links may not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/c/",
        "/account",
        "/churches",
        "/platform",
        "/invite/",
        "/guest/",
        "/reset-password",
      ],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
