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
