import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The shared package ships TypeScript source, so Next compiles it too.
  transpilePackages: ["@emmaus/shared"],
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
};

export default config;
