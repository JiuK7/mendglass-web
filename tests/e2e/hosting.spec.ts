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

test("build files are cached for a year, pages are not", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const stylesheet = await page
    .locator('link[rel="stylesheet"]')
    .first()
    .getAttribute("href");

  const cacheControl = async (path: string) =>
    (await request.get(path)).headers()["cache-control"];
  expect(await cacheControl(stylesheet!)).toBe(
    "public,max-age=31536000,immutable",
  );
  expect(await cacheControl("/")).toBe("public, max-age=0, must-revalidate");
});
