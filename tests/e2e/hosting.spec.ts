import { expect, test } from "@playwright/test";

// How the host serves the built files (docs/decisions/006-static-export.md).

test("an unknown address gets the site's 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  // The site's own page, with its header, not the host's plain text.
  await expect(
    page.getByRole("link", { name: "Mendglass home" }),
  ).toBeVisible();
});

test("the endpoint says it is ready", async ({ request }) => {
  expect((await request.get("/api/enquiry")).status()).toBe(204);
});

const image = "/brand/mendglass-wordmark-carbon.svg";
for (const path of ["/", "/contact", image, "/no-such-page"]) {
  test(`${path} carries the security headers`, async ({ request }) => {
    expect((await request.get(path)).headers()).toMatchObject({
      "strict-transport-security": "max-age=31536000",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "content-security-policy":
        "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    });
  });
}

// If a page asks for a script the host does not have, for example while a new
// version is going live, the browser must not remember that answer. If it did,
// the contact form would stay switched off on every later visit.
test("no answer is reused without asking the host again", async ({
  page,
  request,
}) => {
  await page.goto("/contact");
  const script = await page
    .locator('script[src^="/_next/static/"]')
    .first()
    .getAttribute("src");

  for (const [path, status] of [
    ["/_next/static/chunks/no-such-file.js", 404],
    [script!, 200],
    ["/contact", 200],
  ] as const) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(status);
    expect(response.headers()["cache-control"], path).toBe(
      "public, max-age=0, must-revalidate",
    );
  }
});

// In Next.js 16.5.2 and 16.5.3 this left the new page blank when the link had
// been prefetched, so SiteLink switches prefetching off (ADR 006).
test("a link opens its page even when its background request fails", async ({
  page,
}) => {
  // The contact page's content, in any of the files Next.js may ask for. The
  // _tree file, a list of the page's parts, is let through: the page stayed
  // blank only when the list arrived and the content then failed.
  const content = /\/contact(?!.*_tree).*\.txt/;
  let failRequests!: () => void;
  const clicked = new Promise<void>((resolve) => (failRequests = resolve));
  let failures = 0;
  await page.route(content, async (route) => {
    await clicked;
    failures++;
    await route.abort();
  });

  await page.goto("/");
  // A prefetch starts just after the page loads. If there is one, click while
  // it is still on its way.
  await page.waitForRequest(content, { timeout: 1_000 }).catch(() => {});
  await page
    .locator("header")
    .getByRole("link", { name: "Discuss your website" })
    .click();
  failRequests();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Tell Mendglass about your restaurant's website.",
  );
  // Guards the test itself: something must have failed.
  expect(failures).toBeGreaterThan(0);
});
