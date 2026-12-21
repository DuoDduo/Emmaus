/**
 * Public details about Emmaus itself, shown on the contact, terms and privacy pages.
 * The contact address comes from NEXT_PUBLIC_CONTACT_EMAIL (apps/web/.env.local,
 * or a repository variable for the GitHub Pages build).
 */
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : undefined;

export const SITE = {
  name: "Emmaus",
  /**
   * The public address, for links that search engines and link previews use.
   * Set NEXT_PUBLIC_SITE_URL (e.g. https://emmaus.example.org); on Vercel the
   * project's production address is used when it is not set. No trailing slash.
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL || vercelUrl || "http://localhost:3000").replace(
    /\/$/,
    "",
  ),
  tagline: "Gather your church online. Walk the Word together.",
  description:
    "Video Bible studies, voice prayer rooms and Sunday livestreams, with a shared Bible " +
    "that follows the leader, live quizzes and recordings, under your church's own name.",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  legalUpdated: "21 December 2026",
};
