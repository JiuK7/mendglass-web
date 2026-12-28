import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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

export default nextConfig;
