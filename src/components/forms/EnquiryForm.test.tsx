import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HONEYPOT_FIELD } from "@/lib/validation/enquiry";
import { EnquiryForm } from "./EnquiryForm";
import { keptEnquiry } from "./kept-enquiry";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  // Each test starts as a fresh page load.
  keptEnquiry.values = {};
  keptEnquiry.sending = undefined;
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const typed = {
  "Your name": "Ada Lovelace",
  "Email address": "ada@example.com",
  "Restaurant or business name": "The Analytical Kitchen",
  "A little more detail": "We would like a new website.",
};

function fillIn() {
  for (const [label, value] of Object.entries(typed)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByLabelText("A new website"));
}

function expectNothingLost() {
  for (const [label, value] of Object.entries(typed)) {
    expect(screen.getByLabelText(label)).toHaveValue(value);
  }
  expect(screen.getByLabelText("A new website")).toBeChecked();
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Send enquiry" }));
}

/** The box or message that holds this heading. */
async function resultWithHeading(name: string) {
  return (await screen.findByRole("heading", { name })).parentElement!;
}

const failureHeading = "Your enquiry couldn't be sent just now.";
const errorHeading = "Please check the highlighted fields.";

test("the button is disabled in the server's HTML, before React runs", () => {
  document.body.innerHTML = renderToString(<EnquiryForm />);
  expect(screen.getByRole("button", { name: "Send enquiry" })).toBeDisabled();
  document.body.innerHTML = "";
});

test("no field cuts pasted text short", () => {
  const { container } = render(<EnquiryForm />);
  expect(container.querySelector("[maxlength]")).toBeNull();
});

describe("errors found in the browser", () => {
  test("are shown as text, tied to their fields, and nothing is sent", async () => {
    render(<EnquiryForm />);
    submit();

    expect(await resultWithHeading(errorHeading)).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();

    const name = screen.getByLabelText("Your name");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription("Enter your name.");
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
      "Your reply is sent here. Enter your email address.",
    );
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
      "Choose what you'd like help with.",
    );
    // The optional field has no error.
    expect(screen.getByLabelText("Current website (optional)")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
  });

  test("each entry in the summary links to its field", async () => {
    const { container } = render(<EnquiryForm />);
    submit();
    await resultWithHeading(errorHeading);

    const targets = screen
      .getAllByRole("link")
      .map((link) => container.querySelector(link.getAttribute("href")!));
    expect(targets).toEqual([
      screen.getByLabelText("Your name"),
      screen.getByLabelText("Email address"),
      screen.getByLabelText("Restaurant or business name"),
      screen.getByLabelText("A new website"),
      screen.getByLabelText("A little more detail"),
    ]);
  });

  test("focus returns to the summary when the same errors come back", async () => {
    render(<EnquiryForm />);
    submit();
    const summary = await resultWithHeading(errorHeading);
    screen.getByLabelText("Your name").focus();
    expect(summary).not.toHaveFocus();

    submit();
    await waitFor(() => expect(summary).toHaveFocus());
  });
});

test("while sending: button disabled, status announced, one request only", async () => {
  let answer!: (response: Response) => void;
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { container } = render(<EnquiryForm />);
  const liveRegion = container.querySelector('[aria-live="polite"]');
  expect(liveRegion).toBeEmptyDOMElement();

  fillIn();
  submit();

  const button = screen.getByRole("button", { name: "Sending…" });
  expect(button).toBeDisabled();
  expect(liveRegion).toHaveTextContent("Sending…");
  fireEvent.click(button);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  answer(Response.json({ status: "accepted" }));
  await screen.findByRole("heading", { name: /^Thank you/ });
});

test("success replaces the form and takes focus", async () => {
  fetchMock.mockResolvedValue(Response.json({ status: "accepted" }));
  const { container } = render(<EnquiryForm />);
  fillIn();
  submit();

  expect(
    await resultWithHeading("Thank you. Your enquiry has been sent."),
  ).toHaveFocus();
  expect(container.querySelector("form")).toBeNull();

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("/api/enquiry");
  expect(JSON.parse(init!.body as string)).toEqual({
    name: "Ada Lovelace",
    email: "ada@example.com",
    businessName: "The Analytical Kitchen",
    websiteUrl: "",
    helpType: "new-website",
    description: "We would like a new website.",
    [HONEYPOT_FIELD]: "",
  });
});

test("the server's field errors use the same messages", async () => {
  fetchMock.mockResolvedValue(
    Response.json(
      { status: "invalid", fieldErrors: { email: "invalid" } },
      { status: 422 },
    ),
  );
  render(<EnquiryForm />);
  fillIn();
  submit();

  expect(await resultWithHeading(errorHeading)).toHaveFocus();
  expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
    /Enter an email address in the format name@example\.com\.$/,
  );
  expectNothingLost();
});

describe("failure keeps everything typed and can be retried", () => {
  const json = (status: number, body: unknown) => () =>
    Promise.resolve(Response.json(body, { status }));

  test.each<[string, () => Promise<Response>]>([
    ["413", json(413, { status: "too-large" })],
    ["415", json(415, { status: "unsupported" })],
    ["500", json(500, { status: "error" })],
    ["503", json(503, { status: "unavailable" })],
    ["a 422 with no field errors", json(422, { status: "invalid" })],
    [
      "a 422 with an unknown code",
      json(422, { status: "invalid", fieldErrors: { name: "other" } }),
    ],
    ["a 200 that is not an acceptance", json(200, null)],
    ["a page that is not JSON", async () => new Response("<html>")],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s", async (_label, answer) => {
    fetchMock.mockImplementationOnce(answer);
    render(<EnquiryForm />);
    fillIn();
    submit();

    const failure = await resultWithHeading(failureHeading);
    expect(failure).toHaveFocus();
    expect(failure).toHaveTextContent(
      "Nothing was lost. Please try again in a moment, or email hello@mendglass.com directly.",
    );
    expect(
      screen.getByRole("link", { name: "hello@mendglass.com" }),
    ).toHaveAttribute("href", "mailto:hello@mendglass.com");
    expectNothingLost();

    fetchMock.mockResolvedValueOnce(Response.json({ status: "accepted" }));
    submit();
    await screen.findByRole("heading", { name: /^Thank you/ });
  });
});

// Following a link removes the contact page, and coming back builds it again.
// tests/e2e/contact.spec.ts does the same with real links.
describe("leaving the page and coming back", () => {
  test("keeps text typed before React was running", () => {
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<EnquiryForm />);
    // A slow phone: the visitor types into the ready-made HTML. React never
    // sees an event for this.
    screen.getByLabelText<HTMLInputElement>("Your name").value = "Ada";

    render(<EnquiryForm />, { container, hydrate: true }).unmount();
    render(<EnquiryForm />);

    expect(screen.getByLabelText("Your name")).toHaveValue("Ada");
  });

  test("shows a failure that arrived while away, with the text", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { unmount } = render(<EnquiryForm />);
    fillIn();
    submit();

    unmount();
    answer(Response.json({ status: "unavailable" }, { status: 503 }));
    render(<EnquiryForm />);

    expect(await resultWithHeading(failureHeading)).toHaveFocus();
    expectNothingLost();
  });
});
