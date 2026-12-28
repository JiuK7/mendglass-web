import { expect, test, type Page } from "@playwright/test";
import { noKeyReachesLinks } from "./keyboard";
import { widths } from "./routes";
import { slowConnection } from "./slow-connection";

// Brief 7: the contact page and its form. The server under test uses the
// test sink (playwright.config.ts), so nothing is delivered anywhere.

const success = "Thank you. Your enquiry has been sent.";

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

const sendButton = (page: Page) =>
  page.getByRole("button", { name: "Send enquiry" });

/** The focused box or message that holds this heading. */
const focusedResult = (page: Page, heading: string) =>
  page.locator(":focus").filter({
    has: page.getByRole("heading", { name: heading }),
  });

test("the header link reaches the contact page", async ({ page }) => {
  await page.goto("/");
  await page
    .locator("header")
    .getByRole("link", { name: "Discuss your website" })
    .click();

  await expect(page).toHaveURL("/contact");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Tell Mendglass about your restaurant's website.",
  );
});

test("an empty submission shows errors, and a summary link goes to its field", async ({
  page,
}) => {
  await page.goto("/contact");
  await sendButton(page).click();

  await expect(
    focusedResult(page, "Please check the highlighted fields."),
  ).toBeVisible();
  await expect(page.locator("#name-error")).toHaveText("Enter your name.");

  await page.getByRole("link", { name: "Choose what you'd like" }).click();
  await expect(page.getByLabel("A new website")).toBeFocused();
  await expect(page.getByText("What would you like help with?")).toBeInViewport(
    { ratio: 1 },
  );
});

test("summary links keep everything typed, the address and the page", async ({
  page,
}) => {
  // Phone-sized, so the fields are off screen until a link jumps to them.
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/contact");
  await page.getByLabel("Restaurant or business name").fill("The Kitchen");
  await page.getByLabel("Current website (optional)").fill("example.co.uk");
  await page.getByLabel("Not sure yet").check();
  await page.getByLabel("A little more detail").fill("Hard to read menu.");
  await sendButton(page).click();
  await expect(
    focusedResult(page, "Please check the highlighted fields."),
  ).toBeVisible();

  // A reload would lose this mark.
  await page.evaluate(() => {
    document.documentElement.dataset.sameLoad = "yes";
  });

  for (const [message, label] of [
    ["Enter your name.", "Your name"],
    ["Enter your email address.", "Email address"],
  ]) {
    await page.getByRole("link", { name: message }).click();

    await expect(page.getByLabel(label)).toBeFocused();
    await expect(page.getByText(label, { exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expect(page).toHaveURL("/contact");
    await expect(page.locator("html")).toHaveAttribute("data-same-load", "yes");
    await expect(page.getByLabel("Restaurant or business name")).toHaveValue(
      "The Kitchen",
    );
    await expect(page.getByLabel("Current website (optional)")).toHaveValue(
      "example.co.uk",
    );
    await expect(page.getByLabel("Not sure yet")).toBeChecked();
    await expect(page.getByLabel("A little more detail")).toHaveValue(
      "Hard to read menu.",
    );
  }
});

test("pasted text over the limit is kept, with a message", async ({ page }) => {
  await page.goto("/contact");
  await fillIn(page);
  const long = "a".repeat(2001);
  await page.getByLabel("A little more detail").fill(long);
  await sendButton(page).click();

  await expect(page.locator("#description-error")).toHaveText(
    "Keep this to 2,000 characters or fewer.",
  );
  await expect(page.getByLabel("A little more detail")).toHaveValue(long);
});

test("a valid submission succeeds, once, with no third-party requests", async ({
  page,
  baseURL,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto("/contact");
  await fillIn(page);
  const answer = page.waitForResponse("**/api/enquiry");
  await sendButton(page).dblclick();

  expect((await answer).status()).toBe(200);
  await expect(focusedResult(page, success)).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);

  expect(requests.filter((url) => url.endsWith("/api/enquiry"))).toHaveLength(
    1,
  );
  const origin = new URL(baseURL!).origin;
  expect(requests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
});

test("a 503 shows the retry message and keeps what was typed", async ({
  page,
}) => {
  await page.route("**/api/enquiry", (route) =>
    route.fulfill({ status: 503, json: { status: "unavailable" } }),
  );
  await page.goto("/contact");
  await fillIn(page);
  await sendButton(page).click();

  await expect(
    focusedResult(page, "Your enquiry couldn't be sent just now."),
  ).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Ada Lovelace");
  await expect(page.getByLabel("A new website")).toBeChecked();

  await page.unroute("**/api/enquiry");
  await sendButton(page).click();
  await expect(focusedResult(page, success)).toBeVisible();
});

test("the form can be completed with the keyboard alone", async ({
  page,
  browserName,
}) => {
  await page.goto("/contact");
  await expect(sendButton(page)).toBeEnabled();
  const { keyboard } = page;

  // Safari's Tab key skips links, radio buttons and buttons unless a setting
  // is on; on a Mac, Option+Tab reaches them all.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";

  // Skip link, wordmark, header link, email link, then the first field.
  // On Windows, WebKit's Tab passes over the four links (keyboard.ts).
  const stops = noKeyReachesLinks(browserName) ? 1 : 5;
  for (let i = 0; i < stops; i++) await keyboard.press(tab);
  await expect(page.getByLabel("Your name")).toBeFocused();
  await keyboard.type("Ada Lovelace");
  await keyboard.press(tab);
  await keyboard.type("ada@example.com");
  await keyboard.press(tab);
  await keyboard.type("The Analytical Kitchen");
  await keyboard.press(tab);
  await keyboard.type("example.co.uk");
  await keyboard.press(tab);
  await keyboard.press("Space");
  await keyboard.press("ArrowDown");
  await expect(
    page.getByLabel("Redesigning an existing website"),
  ).toBeChecked();
  await keyboard.press(tab);
  await expect(page.getByLabel("A little more detail")).toBeFocused();
  await keyboard.type("Our menu is hard to read on a phone.");
  // The hidden honeypot is never reached: the next stop is the button.
  await keyboard.press(tab);
  await expect(sendButton(page)).toBeFocused();
  await keyboard.press("Enter");

  await expect(focusedResult(page, success)).toBeVisible();
});

test("the honeypot is hidden", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.locator('input[name="subject"]')).toBeHidden();
});

for (const width of widths) {
  test(`nothing scrolls sideways at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/contact");
    await sendButton(page).click();
    await expect(page.locator("#name-error")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  });
}

// Following a link removes the contact page. The form keeps what was typed, and
// an enquiry being sent, in memory (src/components/forms/kept-enquiry.ts).
test.describe("leaving by a link and coming back", () => {
  async function leaveAndReturn(page: Page) {
    await page.getByRole("link", { name: "Mendglass home" }).click();
    await expect(page).toHaveURL("/");
    await page.getByRole("link", { name: "Discuss your website" }).click();
    await expect(page).toHaveURL("/contact");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Tell Mendglass about your restaurant's website.",
    );
  }

  test("after success, shows an empty form", async ({ page }) => {
    await page.goto("/contact");
    await fillIn(page);
    await sendButton(page).click();
    await expect(focusedResult(page, success)).toBeVisible();

    await leaveAndReturn(page);

    await expect(sendButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: success })).toHaveCount(0);
    await expect(page.getByLabel("Your name")).toHaveValue("");
    await expect(page.getByLabel("A little more detail")).toHaveValue("");
    await expect(page.getByLabel("A new website")).not.toBeChecked();
  });

  for (const [label, heading] of [
    ["a field error", "Please check the highlighted fields."],
    ["a failed send", "Your enquiry couldn't be sent just now."],
  ]) {
    test(`after ${label}, keeps the text but not the message or focus`, async ({
      page,
    }) => {
      await page.route("**/api/enquiry", (route) =>
        route.fulfill({ status: 503, json: { status: "unavailable" } }),
      );
      await page.goto("/contact");
      await fillIn(page);
      if (label === "a field error") {
        await page.getByLabel("Email address").fill("ada");
      }
      await sendButton(page).click();
      await expect(focusedResult(page, heading)).toBeVisible();

      // Recorded as it happens: focus on a message that then disappears
      // would leave no trace afterwards.
      await page.evaluate(() => {
        document.addEventListener("focusin", (event) => {
          if ((event.target as Element).closest("form")) {
            document.documentElement.dataset.formFocused = "yes";
          }
        });
      });
      await leaveAndReturn(page);

      await expect(sendButton(page)).toBeVisible();
      await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
      await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
      await expect(page.getByLabel("Your name")).toHaveValue("Ada Lovelace");
      await expect(page.getByLabel("A new website")).toBeChecked();
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-form-focused",
      );
    });
  }

  test("stores nothing on the visitor's device", async ({ page, context }) => {
    await page.goto("/contact");
    await fillIn(page);
    await leaveAndReturn(page);
    await expect(page.getByLabel("Your name")).toHaveValue("Ada Lovelace");

    expect(await context.cookies()).toEqual([]);
    expect(
      await page.evaluate(async () => [
        localStorage.length,
        sessionStorage.length,
        (await indexedDB.databases()).length,
      ]),
    ).toEqual([0, 0, 0]);
  });

  test("while sending, still shows the result", async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/enquiry", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/contact");
    await fillIn(page);
    await sendButton(page).click();
    await expect(page.getByRole("button", { name: "Sending…" })).toBeVisible();

    await page.getByRole("link", { name: "Mendglass home" }).click();
    await expect(page).toHaveURL("/");
    const answer = page.waitForResponse("**/api/enquiry");
    release();
    await (await answer).finished();
    await page.getByRole("link", { name: "Discuss your website" }).click();

    await expect(page.getByRole("heading", { name: success })).toBeVisible();
  });

  test("while sending, still arrives when the link becomes a full page load", async ({
    page,
    baseURL,
  }) => {
    // Playwright's own events can't show whether the browser cancelled the
    // enquiry: they report it as cancelled either way.
    const connection = await slowConnection(baseURL!);
    try {
      await page.goto(`${connection.url}/contact`);
      await fillIn(page);
      await sendButton(page).click();
      await expect.poll(() => connection.enquiries.arrivals).toBe(1);

      // The link's page data is cut off, so the browser loads the whole page.
      const fullPageLoad = page.waitForEvent("load");
      await page.getByRole("link", { name: "Mendglass home" }).click();
      await fullPageLoad;
      await expect(page).toHaveURL(`${connection.url}/`);
      connection.release();

      await expect.poll(() => connection.enquiries.answers).toEqual([200]);
      expect(connection.enquiries.arrivals).toBe(1);
    } finally {
      connection.close();
    }
  });
});
