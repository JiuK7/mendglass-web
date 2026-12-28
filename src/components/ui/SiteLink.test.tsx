import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { SiteLink } from "./SiteLink";

// That nothing is prefetched, and why it matters, is tested in a real browser
// in tests/e2e/hosting.spec.ts.

test("is a real link, and prefetching cannot be switched on", () => {
  render(
    // @ts-expect-error -- `pnpm typecheck` fails here if `prefetch` is allowed.
    <SiteLink href="/contact" prefetch className="underline">
      Contact
    </SiteLink>,
  );
  const link = screen.getByRole("link", { name: "Contact" });
  expect(link).toHaveAttribute("href", "/contact");
  expect(link).toHaveClass("underline");
});
