import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    // `next build` writes every page to out/ as plain files, so no server
    // renders pages. See docs/decisions/006-static-export.md.
    // Cache Components and Partial Prefetching are off because a static
    // export does not support them yet.
    output: "export",
    // No server resizes images. Without this, next/image builds without an
    // error but points at addresses that do not exist. Brief 8 decides how
    // images are sized.
    images: { unoptimized: true },
    // A static export cannot contain an endpoint that answers POST, so files
    // ending in .server.ts exist for `pnpm dev` only. On Cloudflare,
    // worker/index.ts answers instead.
    pageExtensions:
      phase === PHASE_DEVELOPMENT_SERVER
        ? ["server.ts", "tsx", "ts"]
        : ["tsx", "ts"],
    // Both write instructions for AI agents into AGENTS.md on every
    // `next dev`. This project keeps its own in CLAUDE.md. The second also
    // turns off Next.js's reminder about security updates, so run
    // `pnpm audit` for those.
    agentRules: false,
    experimental: { agentUpgrade: false },
    // Tailwind CSS 4 through its Turbopack loader (the create-next-app setup).
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
