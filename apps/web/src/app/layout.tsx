import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { themeScript } from "@/components/layout/theme-script";
import { SITE } from "@/lib/site";
import { figtree, fraunces } from "@/styles/fonts";
import { Providers } from "./providers";
import "@/styles/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE.url}/`),
  applicationName: SITE.name,
  title: {
    default: `${SITE.name}: gather your church online, walk the Word together`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    "online Bible study",
    "church app",
    "church livestream",
    "prayer meeting online",
    "small group Bible study",
    "church video meetings",
    "Bible quiz",
    "sermon recordings",
  ],
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: "en",
    title: `${SITE.name}: ${SITE.tagline}`,
    description: SITE.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name}: ${SITE.tagline}`,
    description: SITE.description,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F6F1" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1A14" },
  ],
};

/** The root of every page: fonts, theme and data providers. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${fraunces.variable} ${figtree.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
