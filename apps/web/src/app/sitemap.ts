import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** The public pages search engines should know about. Church pages are private. */
const PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/features/", priority: 0.8, changeFrequency: "monthly" },
  { path: "/pricing/", priority: 0.8, changeFrequency: "monthly" },
  { path: "/register/", priority: 0.7, changeFrequency: "monthly" },
  { path: "/faq/", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact/", priority: 0.4, changeFrequency: "monthly" },
  { path: "/sign-up/", priority: 0.4, changeFrequency: "monthly" },
  { path: "/sign-in/", priority: 0.3, changeFrequency: "monthly" },
  { path: "/privacy/", priority: 0.2, changeFrequency: "monthly" },
  { path: "/terms/", priority: 0.2, changeFrequency: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((page) => ({
    url: `${SITE.url}${page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
