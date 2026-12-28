import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Formatting belongs to Prettier; switch off any rule that would fight it.
  prettier,
  {
    // SiteLink is the one place that may use next/link.
    ignores: ["src/components/ui/SiteLink.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          name: "next/link",
          message:
            "Use SiteLink from @/components/ui/SiteLink. It never prefetches (docs/decisions/006-static-export.md).",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    ".wrangler/**",
    ".claude/skills/**",
  ]),
]);

export default eslintConfig;
