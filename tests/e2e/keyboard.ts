import type { Page } from "@playwright/test";

/**
 * Safari's Tab key leaves links out unless the visitor turns that on, and
 * Option+Tab reaches them. That is the visitor's choice, not a fault in the
 * page. WebKit on Linux (CI) includes links. Playwright's WebKit on Windows has
 * no key that reaches them at all.
 */
export const noKeyReachesLinks = (browserName: string) =>
  browserName === "webkit" && process.platform === "win32";

/** Moves to the next control, as a keyboard user would. */
export async function pressTab(page: Page, browserName: string) {
  if (!noKeyReachesLinks(browserName)) {
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    return;
  }
  // Stands in for the key: focuses the next control in page order. The page has
  // no positive tabindex, so page order is Tab order.
  await page.evaluate(() => {
    const controls = [
      ...document.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, textarea, [tabindex]",
      ),
    ].filter(
      (el) =>
        el.getAttribute("tabindex") !== "-1" && el.getClientRects().length > 0,
    );
    const current = document.activeElement as HTMLElement;
    const next = controls[controls.indexOf(current) + 1];
    if (next) next.focus();
    else current.blur();
  });
}
