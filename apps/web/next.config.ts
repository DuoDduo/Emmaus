import type { NextConfig } from "next";

/**
 * Two ways to build the web app:
 * - Normal (pnpm dev / pnpm build): the full app, served by Next.js.
 * - Static export (NEXT_OUTPUT=export): plain files for GitHub Pages, used by
 *   .github/workflows/pages.yml. Only the public site works there; pages that
 *   need a server (church pages, rooms, invitations) are left out of that build.
 */
const isStaticExport = process.env.NEXT_OUTPUT === "export";

/** Sent with every page. Emmaus is never shown inside another website, where a person could
 * be tricked into pressing its buttons; only Emmaus itself may ask for camera and sound. */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()",
  },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // For files in public/, which Next does not prefix by itself (lib/site.ts).
  env: { NEXT_PUBLIC_BASE_PATH: process.env.PAGES_BASE_PATH ?? "" },
  // The shared package ships TypeScript source, so Next compiles it too.
  transpilePackages: ["@emmaus/shared"],
  ...(isStaticExport
    ? {
        output: "export",
        // GitHub Pages serves the repository at /Emmaus/.
        basePath: process.env.PAGES_BASE_PATH || undefined,
        // /sign-in/ becomes sign-in/index.html, which Pages serves directly.
        // The files are written to apps/web/out. Do not run this export locally
        // while `pnpm dev` is running: both use apps/web/.next.
        trailingSlash: true,
      }
    : {
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
        // Pages from before Emmaus served many churches now live under /c/{slug}.
        async redirects() {
          return [
            { source: "/schedule", destination: "/churches", permanent: false },
            { source: "/library", destination: "/churches", permanent: false },
            { source: "/members", destination: "/churches", permanent: false },
            { source: "/sessions/:id", destination: "/churches", permanent: false },
            { source: "/schedule/:path*", destination: "/churches", permanent: false },
            { source: "/profile", destination: "/account", permanent: false },
          ];
        },
      }),
};

export default config;
