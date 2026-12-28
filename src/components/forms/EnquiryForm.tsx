"use client";

// A client component because it checks the fields, sends the enquiry without
// leaving the page, and moves keyboard focus to the result.

import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type SubmitEvent,
} from "react";
import type { EnquiryResponseBody } from "@/app/api/enquiry/handler";
import { Button } from "@/components/ui/Button";
import {
  contactEmail,
  enquiryFormCopy as copy,
  fieldCopy,
  fieldErrorMessages,
  helpTypeLabels,
} from "@/content/contact";
import {
  helpTypes,
  HONEYPOT_FIELD,
  parseEnquiry,
  type Enquiry,
  type EnquiryFieldErrors,
} from "@/lib/validation/enquiry";
import { keptEnquiry } from "./kept-enquiry";

type FieldName = keyof Enquiry;
type FieldMessages = Partial<Record<FieldName, string>>;

export type FormState =
  | { kind: "editing" | "pending" | "failed" | "sent" }
  | { kind: "invalid"; messages: FieldMessages };

// The server gives up on delivery after 8 seconds, so a longer silence means
// the connection is lost. Without this the button could stay on "Sending…".
const RESPONSE_TIMEOUT_MS = 20_000;

const fieldNames = Object.keys(fieldCopy) as FieldName[];

function messagesFor(fieldErrors: EnquiryFieldErrors): FieldMessages {
  const messages: FieldMessages = {};
  for (const field of fieldNames) {
    const code = fieldErrors[field];
    const message = code && fieldErrorMessages[field][code];
    if (message) messages[field] = message;
  }
  return messages;
}

/** Sends the enquiry. Anything but a clear yes or a list of field errors is "failed". */
async function send(values: Record<string, unknown>): Promise<FormState> {
  try {
    const response = await fetch("/api/enquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
      signal: AbortSignal.timeout(RESPONSE_TIMEOUT_MS),
      // Lets the enquiry arrive even if the visitor follows a link meanwhile
      // and the browser has to load the whole page. Otherwise it is cancelled.
      keepalive: true,
    });
    const body = (await response.json()) as EnquiryResponseBody;
    if (response.ok && body.status === "accepted") return { kind: "sent" };
    if (response.status === 422 && body.fieldErrors) {
      const messages = messagesFor(body.fieldErrors);
      if (Object.keys(messages).length > 0)
        return { kind: "invalid", messages };
    }
  } catch {
    // No connection, no answer in time, or an answer that is not JSON.
  }
  return { kind: "failed" };
}

const noSubscription = () => () => {};

/** False in the server's HTML, true once React runs in the browser. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

const helpId = (name: FieldName) => `${name}-help`;
const errorId = (name: FieldName) => `${name}-error`;
const labelId = (name: FieldName) => `${name}-label`;

/** Focuses a field and scrolls to its label, which sits above it. */
function goToField(name: FieldName) {
  document.getElementById(name)?.focus({ preventScroll: true });
  document.getElementById(labelId(name))?.scrollIntoView();
}

function describedBy(name: FieldName, message?: string): string | undefined {
  return (
    [fieldCopy[name].help && helpId(name), message && errorId(name)]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

function FieldError({ name, message }: { name: FieldName; message?: string }) {
  return (
    message && (
      <p id={errorId(name)} className="mt-1 text-body-sm font-medium">
        {message}
      </p>
    )
  );
}

// An invalid field gets a thicker, darker edge as well as its message.
const controlClasses =
  "mt-2 block min-h-11 w-full rounded-md border border-neutral bg-neutral-lightest px-3 py-2 text-body aria-invalid:border-carbon aria-invalid:ring-1 aria-invalid:ring-carbon";

type TextFieldProps = Pick<
  ComponentProps<"input">,
  "type" | "autoComplete" | "required"
> & { name: FieldName; message?: string; multiLine?: boolean };

// There is no maxLength on purpose: it would silently cut pasted text. The
// schema's "too long" message appears instead.
function TextField({ name, message, multiLine, ...props }: TextFieldProps) {
  const { label, help } = fieldCopy[name];
  const shared = {
    id: name,
    name,
    "aria-describedby": describedBy(name, message),
    "aria-invalid": message !== undefined,
  };

  return (
    <div>
      <label
        id={labelId(name)}
        htmlFor={name}
        className="scroll-mt-4 font-medium"
      >
        {label}
      </label>
      {help && (
        <p id={helpId(name)} className="text-body-sm text-neutral-dark">
          {help}
        </p>
      )}
      <FieldError name={name} message={message} />
      {multiLine ? (
        <textarea
          {...shared}
          required={props.required}
          rows={6}
          className={controlClasses}
        />
      ) : (
        <input {...shared} {...props} className={controlClasses} />
      )}
    </div>
  );
}

/** The first option carries the field's own id, so the error summary can link to it. */
const helpTypeId = (index: number) =>
  index === 0 ? "helpType" : `helpType-${index}`;

function HelpTypeField({ message }: { message?: string }) {
  return (
    <fieldset
      role="radiogroup"
      aria-describedby={describedBy("helpType", message)}
      aria-invalid={message !== undefined}
      className="group"
    >
      <legend id={labelId("helpType")} className="scroll-mt-4 font-medium">
        {fieldCopy.helpType.label}
      </legend>
      <FieldError name="helpType" message={message} />
      <div className="mt-2 rounded-md border border-neutral bg-neutral-lightest px-3 py-1 group-aria-invalid:border-carbon group-aria-invalid:ring-1 group-aria-invalid:ring-carbon">
        {helpTypes.map((value, index) => (
          <label key={value} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              id={helpTypeId(index)}
              name="helpType"
              value={value}
              required
              className="size-5 shrink-0 accent-carbon"
            />
            {helpTypeLabels[value]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function EnquiryForm() {
  const [state, setState] = useState<FormState>(() => ({
    kind: keptEnquiry.sending ? "pending" : "editing",
  }));
  const sent = state.kind === "sent";
  const hydrated = useHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Every attempt that ends sets a new state object, so focus moves to the
  // result each time, even when the same errors come back. A layout effect
  // runs in the same step that shows the result, never a moment later.
  useLayoutEffect(() => {
    resultRef.current?.focus();
  }, [state]);

  // Keeps what was typed when the visitor follows a link away, and puts it back
  // when they return. Reading the fields as they go, not on each change, also
  // catches text typed before React was running. After a success there is
  // nothing to keep.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (sent || !form) {
      keptEnquiry.values = {};
      return;
    }
    for (const [name, value] of Object.entries(keptEnquiry.values)) {
      const field = form.elements.namedItem(name);
      if (field && "value" in field) field.value = String(value);
    }
    return () => {
      keptEnquiry.values = Object.fromEntries(new FormData(form));
    };
  }, [sent]);

  // Shows the result once the answer arrives. If the visitor has left by then,
  // the result waits in keptEnquiry until they are back. A layout effect stops
  // listening as the page is removed, so no result is lost in between.
  useLayoutEffect(() => {
    if (state.kind !== "pending") return;
    let onPage = true;
    keptEnquiry.sending?.then((result) => {
      if (!onPage) return;
      keptEnquiry.sending = undefined;
      setState(result);
    });
    return () => {
      onPage = false;
    };
  }, [state]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // The fields are not held in React state: the browser keeps what was
    // typed, so nothing is lost when sending fails.
    const values = Object.fromEntries(new FormData(event.currentTarget));

    const parsed = parseEnquiry(values);
    if (!parsed.success) {
      setState({ kind: "invalid", messages: messagesFor(parsed.fieldErrors) });
      return;
    }

    // The values as typed, with the honeypot. The server normalises them.
    keptEnquiry.sending = send(values);
    setState({ kind: "pending" });
  }

  if (sent) {
    return (
      <div ref={resultRef} tabIndex={-1} className="self-start rounded-md">
        <h2 className="text-heading-2">{copy.success.heading}</h2>
        <p className="mt-4 max-w-prose">{copy.success.text}</p>
      </div>
    );
  }

  const pending = state.kind === "pending";
  const messages = state.kind === "invalid" ? state.messages : {};

  return (
    // noValidate: the schema does the checking, with the approved messages,
    // instead of the browser's own pop-ups.
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="space-y-6"
    >
      {(state.kind === "invalid" || state.kind === "failed") && (
        <div
          ref={resultRef}
          tabIndex={-1}
          className="rounded-md border-2 border-carbon p-5"
        >
          {state.kind === "invalid" ? (
            <>
              <h2 className="text-heading-3">{copy.errorSummary}</h2>
              <ul className="mt-2">
                {fieldNames.map(
                  (name) =>
                    messages[name] && (
                      <li key={name}>
                        <a
                          href={`#${name}`}
                          // Following the link would change the address. The
                          // owner's iPhone then lost the typed text (not
                          // reproduced in Playwright's WebKit).
                          onClick={(event) => {
                            event.preventDefault();
                            goToField(name);
                          }}
                          className="inline-flex min-h-11 items-center underline"
                        >
                          {messages[name]}
                        </a>
                      </li>
                    ),
                )}
              </ul>
            </>
          ) : (
            <>
              <h2 className="text-heading-3">{copy.failure.heading}</h2>
              <p className="mt-2">
                {copy.failure.textBeforeEmail}{" "}
                <a href={`mailto:${contactEmail}`} className="underline">
                  {contactEmail}
                </a>{" "}
                {copy.failure.textAfterEmail}
              </p>
            </>
          )}
        </div>
      )}

      <p className="text-body-sm text-neutral-dark">{copy.requiredNote}</p>

      <TextField
        name="name"
        message={messages.name}
        autoComplete="name"
        required
      />
      <TextField
        name="email"
        message={messages.email}
        type="email"
        autoComplete="email"
        required
      />
      <TextField
        name="businessName"
        message={messages.businessName}
        autoComplete="organization"
        required
      />
      <TextField
        name="websiteUrl"
        message={messages.websiteUrl}
        type="url"
        autoComplete="url"
      />
      <HelpTypeField message={messages.helpType} />
      <TextField
        name="description"
        message={messages.description}
        multiLine
        required
      />

      {/* The honeypot: only bots fill it in. */}
      <input
        type="text"
        name={HONEYPOT_FIELD}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
      />

      <p className="text-body-sm text-neutral-dark">{copy.privacyNote}</p>

      {/*
       * Disabled while sending, so one enquiry cannot be sent twice. Also
       * disabled until React is running: before that the browser would submit
       * the form itself and put what was typed in the page address.
       */}
      <Button type="submit" disabled={pending || !hydrated}>
        {pending ? copy.submitPending : copy.submit}
      </Button>

      {/*
       * Tells screen readers that sending has started. The result is not
       * repeated here, because focus moves to it and it is read out then.
       */}
      <p aria-live="polite" className="sr-only">
        {pending && copy.submitPending}
      </p>
    </form>
  );
}
