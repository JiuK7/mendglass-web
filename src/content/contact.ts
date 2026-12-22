import type {
  Enquiry,
  FieldErrorCode,
  HelpType,
} from "@/lib/validation/enquiry";

// Copy for /contact. The owner approved every string here on 22 December
// 2026. It is locked: change it only with the owner's approval.
//
// Two exports, so the browser downloads only the form's words.

/** The studio's public address, used in every mailto link on this page. */
export const contactEmail = "hello@mendglass.com";

/** The page itself, rendered on the server. */
export const contactCopy = {
  heading: "Tell Mendglass about your restaurant's website.",
  intro:
    "You don't need a finished brief. A few lines about the restaurant and what isn't working is enough to start a conversation.",
  nextSteps: {
    heading: "What happens next",
    // `lead` is the first part of each step, in medium weight.
    steps: [
      {
        lead: "Your message is read.",
        rest: "Every enquiry is read by the person who would do the work.",
      },
      {
        lead: "You get a reply by email",
        rest: "within three working days.",
      },
      {
        lead: "If it looks like a fit, a short call follows",
        rest: "to understand the restaurant and what guests need from the website. There is no obligation and no charge for that conversation.",
      },
    ],
  },
  // Followed by the address as a link, then a full stop.
  directContact: "Prefer email? Write to",
} as const;

/** The form, which runs in the browser. */
export const enquiryFormCopy = {
  requiredNote: "All fields are required unless marked optional.",
  privacyNote:
    "Mendglass uses these details only to respond to your enquiry and discuss any work that follows.",
  submit: "Send enquiry",
  submitPending: "Sending…",
  errorSummary: "Please check the highlighted fields.",
  success: {
    heading: "Thank you. Your enquiry has been sent.",
    text: "A reply will come to the email address you gave within three working days. If you don't see it, check your junk folder.",
  },
  failure: {
    heading: "Your enquiry couldn't be sent just now.",
    // The address, as a link, goes between these two.
    textBeforeEmail: "Nothing was lost. Please try again in a moment, or email",
    textAfterEmail: "directly.",
  },
} as const;

export const fieldCopy: Record<
  keyof Enquiry,
  { label: string; help?: string }
> = {
  name: { label: "Your name" },
  email: { label: "Email address", help: "Your reply is sent here." },
  businessName: { label: "Restaurant or business name" },
  websiteUrl: {
    label: "Current website (optional)",
    help: "Leave blank if there isn't one yet.",
  },
  helpType: { label: "What would you like help with?" },
  description: {
    label: "A little more detail",
    help: "What's prompting this, and what would you like guests to be able to do more easily?",
  },
};

export const helpTypeLabels: Record<HelpType, string> = {
  "new-website": "A new website",
  "website-redesign": "Redesigning an existing website",
  "ongoing-care": "Ongoing care for a website",
  "not-sure": "Not sure yet",
  other: "Something else",
};

/**
 * The words for each error code in src/lib/validation/enquiry.ts, whether
 * the browser or the server found the problem. contact.test.ts checks that
 * every code a field can return is here.
 */
export const fieldErrorMessages: Record<
  keyof Enquiry,
  Partial<Record<FieldErrorCode, string>>
> = {
  name: {
    required: "Enter your name.",
    "too-long": "Name must be 100 characters or fewer.",
    invalid: "Remove any unusual characters and try again.",
  },
  email: {
    required: "Enter your email address.",
    "too-long": "Email address must be 254 characters or fewer.",
    invalid: "Enter an email address in the format name@example.com.",
  },
  businessName: {
    required: "Enter the restaurant or business name.",
    "too-long": "Business name must be 150 characters or fewer.",
    invalid: "Remove any unusual characters and try again.",
  },
  websiteUrl: {
    "too-long": "Enter a shorter web address, or leave this blank.",
    invalid: "Enter a web address such as example.co.uk, or leave this blank.",
  },
  helpType: {
    required: "Choose what you'd like help with.",
    invalid: "Choose what you'd like help with.",
  },
  description: {
    required: "Add a sentence or two about what you need.",
    "too-short": "Add a sentence or two about what you need.",
    "too-long": "Keep this to 2,000 characters or fewer.",
    invalid: "Remove any unusual characters and try again.",
  },
};
