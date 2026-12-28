import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { routes } from "./routes";

// An automatic scan with axe-core, against the WCAG 2.0, 2.1 and 2.2 rules at
// levels A and AA. It finds only some accessibility problems, so it does not
// replace trying the site with a keyboard and a screen reader. No rule or part
// of a page is left out.
const tags = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22a",
  "wcag22aa",
];

async function expectNoViolations(page: Page) {
  const { violations, passes } = await new AxeBuilder({ page })
    .withTags(tags)
    .analyze();
  // Guards the scan itself: rules must have run.
  expect(passes.length).toBeGreaterThan(0);
  expect(
    violations.map(({ id, help, nodes }) => ({
      id,
      help,
      elements: nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);
}

// The exported HTML is complete before React starts, so the heading is enough:
// it shows the page is there to scan, and a blank page fails.
async function expectHeading(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const sendButton = (page: Page) =>
  page.getByRole("button", { name: "Send enquiry" });

async function fillIn(page: Page) {
  await page.getByLabel("Your name").fill("Ada Lovelace");
  await page.getByLabel("Email address").fill("ada@example.com");
  await page
    .getByLabel("Restaurant or business name")
    .fill("The Analytical Kitchen");
  await page.getByLabel("A new website").check();
  await page
    .getByLabel("A little more detail")
    .fill("We would like a new website.");
}

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });

for (const width of [390, 1440]) {
  test.describe(`at ${width} wide`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const route of routes) {
      test(`${route} has no violations`, async ({ page }) => {
        await page.goto(route);
        await expectHeading(page);
        await expectNoViolations(page);
      });
    }

    test.describe("the enquiry form", () => {
      test.beforeEach(async ({ page }) => {
        await page.goto("/contact");
        // Disabled until React is running.
        await expect(sendButton(page)).toBeEnabled();
      });

      test("empty has no violations", async ({ page }) => {
        await expectNoViolations(page);
      });

      test("with field errors has no violations", async ({ page }) => {
        await sendButton(page).click();
        await expect(
          heading(page, "Please check the highlighted fields."),
        ).toBeVisible();
        await expectNoViolations(page);
      });

      test("while sending has no violations", async ({ page }) => {
        // Never answered, so the form stays in this state. The request ends
        // when the test's page closes.
        await page.route("**/api/enquiry", () => {});
        await fillIn(page);
        await sendButton(page).click();
        const sending = page.getByRole("button", { name: "Sending…" });
        await expect(sending).toBeVisible();
        await expectNoViolations(page);
        // The form gives up after 20 seconds: the scan must have come first.
        await expect(sending).toBeVisible();
      });

      test("after a failed send has no violations", async ({ page }) => {
        await page.route("**/api/enquiry", (route) =>
          route.fulfill({ status: 503, json: { status: "unavailable" } }),
        );
        await fillIn(page);
        await sendButton(page).click();
        await expect(
          heading(page, "Your enquiry couldn't be sent just now."),
        ).toBeVisible();
        await expectNoViolations(page);
      });

      test("after success has no violations", async ({ page }) => {
        await fillIn(page);
        await sendButton(page).click();
        await expect(
          heading(page, "Thank you. Your enquiry has been sent."),
        ).toBeVisible();
        await expectNoViolations(page);
      });
    });
  });
}
