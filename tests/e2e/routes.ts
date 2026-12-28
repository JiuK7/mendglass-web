import { readdirSync } from "node:fs";

/**
 * Every page `pnpm build` wrote, so a new page is checked without anyone adding
 * it here. 404.html is reached by asking for an address that does not exist.
 * _not-found.html is Next.js's own copy of the same page.
 */
export const routes = readdirSync("out", { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".html") && file !== "_not-found.html")
  .map((file) => file.replaceAll("\\", "/").replace(/\.html$/, ""))
  .map((name) => {
    if (name === "404") return "/no-such-page";
    return `/${name.replace(/(^|\/)index$/, "")}`;
  })
  .sort();

/** Phone to desktop. Nothing may scroll sideways at any of them. */
export const widths = [320, 360, 390, 768, 1024, 1280, 1440];
