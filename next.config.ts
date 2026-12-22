import type { NextConfig } from "next";

/** Plain files for any host: `next build` writes the whole site to out/. */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
