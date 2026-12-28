import type { FormState } from "./EnquiryForm";

/**
 * What the visitor has typed, and an enquiry still being sent, kept while they
 * look at another page. Following a link removes the contact page, and its
 * fields with it.
 *
 * Kept in memory only. Nothing is stored on the visitor's device, and a reload
 * or closing the tab clears it.
 */
export const keptEnquiry: {
  values: Record<string, FormDataEntryValue>;
  /** Set until its result has been shown. */
  sending?: Promise<FormState>;
} = { values: {} };
