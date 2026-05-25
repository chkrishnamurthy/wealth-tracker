import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@portfolio/shared"],
  experimental: {
    typedRoutes: false,
  },
};

export default config;
