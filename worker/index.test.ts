// @vitest-environment node
import { readFileSync } from "node:fs";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import worker from "./index";

// Cloudflare's part only: which requests reach the endpoint, and with which
// environment. What the endpoint answers is tested in src/app/api/enquiry/.

const enquiry = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  businessName: "The Analytical Kitchen",
  helpType: "not-sure",
  description: "We would like to talk about a website.",
};

function send(path: string, init?: RequestInit) {
  return worker.fetch(new Request(`https://example.com${path}`, init));
}

function sendEnquiry() {
  return send("/api/enquiry", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(enquiry),
  });
}

beforeEach(() => {
  vi.stubEnv("SITE_ENV", "preview");
  vi.stubEnv("ENQUIRY_SINK", "test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("Cloudflare runs the Worker for the endpoint and nothing else", () => {
  // Running it for pages would bring back the free plan's CPU limit
  // (docs/decisions/006-static-export.md).
  const { config, error } = ts.parseConfigFileTextToJson(
    "wrangler.jsonc",
    readFileSync("wrangler.jsonc", "utf8"),
  );
  expect(error).toBeUndefined();
  expect(config.assets.run_worker_first).toEqual(["/api/enquiry"]);
});

test("a valid environment: enquiries are accepted and GET says ready", async () => {
  expect((await sendEnquiry()).status).toBe(200);
  expect((await send("/api/enquiry")).status).toBe(204);
});

describe("a wrong environment: enquiries are refused and GET says so", () => {
  test.each([
    ["production with no sink", { SITE_ENV: "production", ENQUIRY_SINK: "" }],
    // Wrangler copies NODE_ENV from the machine that deploys. It must not
    // turn a Worker with SITE_ENV forgotten into a development copy, which
    // would accept every enquiry and deliver none.
    ["SITE_ENV forgotten", { SITE_ENV: "", NODE_ENV: "development" }],
    // Every variable is right, but this sink is not built until Brief 22.
    [
      "a sink that cannot be used",
      {
        ENQUIRY_SINK: "n8n",
        N8N_WEBHOOK_URL: "https://workflows.example.com/hook/test",
        N8N_WEBHOOK_SECRET: "secret",
      },
    ],
  ])("%s", async (_label, variables) => {
    for (const [name, value] of Object.entries(variables)) {
      vi.stubEnv(name, value);
    }
    expect((await sendEnquiry()).status).toBe(503);

    const ready = await send("/api/enquiry");
    expect(ready.status).toBe(503);
    expect(await ready.text()).toBe("");
  });
});

test.each(["PUT", "DELETE", "OPTIONS"])("%s is refused", async (method) => {
  const response = await send("/api/enquiry", { method });
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("GET, HEAD, POST");
});

test("any other path is not found", async () => {
  expect((await send("/api/other")).status).toBe(404);
});
