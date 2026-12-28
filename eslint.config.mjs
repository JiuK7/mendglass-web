import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const noPrefetching =
  "next/link and next/form prefetch, which can leave a page blank (docs/decisions/006-static-export.md). For a link, use SiteLink from @/components/ui/SiteLink.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Formatting belongs to Prettier; switch off any rule that would fight it.
  prettier,
  {
    // SiteLink is the one place that may use next/link. The second rule covers
    // import("next/link"), which the first does not see. Its "." stands for
    // the slash, which a selector's pattern cannot contain.
    ignores: ["src/components/ui/SiteLink.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: "^next/(link|form)(\\.js)?$", message: noPrefetching },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ImportExpression[source.value=/^next.(link|form)(\\.js)?$/]",
          message: noPrefetching,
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
