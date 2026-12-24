/**
 * Public details about Emmaus itself, shown on the contact, terms and privacy pages.
 * The API sends the contact form to the same address (contact_email in core/config.py).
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
  contactEmail: "emmaushq@outlook.com",
  legalUpdated: "24 December 2026",
};

/** The Android app: always the newest file attached to a GitHub release. */
export const ANDROID_APP = {
  url: "https://github.com/DuoDduo/Emmaus/releases/latest/download/emmaus.apk",
  size: "73 MB",
};

/** The address of a file in apps/web/public, also where the site sits in a folder. */
export const publicFile = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
