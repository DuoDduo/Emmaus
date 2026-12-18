import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The shared package ships TypeScript source, so Next compiles it too.
  transpilePackages: ["@emmaus/shared"],
};

export default config;
