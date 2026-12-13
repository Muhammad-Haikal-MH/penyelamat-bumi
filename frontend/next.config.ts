import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next" : ".next-prod",
    ...(process.env.NEXT_EXPORT === "1" ? { output: "export" as const, trailingSlash: true } : {}),
    reactStrictMode: true,
    images: {
      unoptimized: true,
    },
  };
}
