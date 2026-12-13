import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next" : ".next-prod",
    // NEXT_EXPORT=1 npm run build writes a fully static site to out/ (serve it with Nginx; no Node process needed).
    ...(process.env.NEXT_EXPORT === "1" ? { output: "export" as const, trailingSlash: true } : {}),
    reactStrictMode: true,
    images: {
      unoptimized: true,
    },
  };
}
