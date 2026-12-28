import { defineConfig, devices } from "@playwright/test";

// Not 3000, where `pnpm dev` runs. A dev server may have real email settings,
// so the tests must never send their enquiries to one.
const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // Tests run against what is deployed: the built files and the Worker, in
  // Cloudflare's own runtime on this machine. Run `pnpm build` first. No
  // account or login is used.
  webServer: {
    // --var wins over .dev.vars, where ENQUIRY_SINK=email would send real
    // email from the tests.
    command: `pnpm exec wrangler dev --port ${port} --var SITE_ENV:preview --var ENQUIRY_SINK:test`,
    url: baseURL,
    // Always start a new server, so the settings above are the ones in use. If
    // something already answers on the port, Playwright stops with an error.
    reuseExistingServer: false,
  },
});
