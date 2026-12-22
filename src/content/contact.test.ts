// @vitest-environment node
import { expect, test } from "vitest";
import {
  enquiryLimits,
  enquirySchema,
  parseEnquiry,
} from "@/lib/validation/enquiry";
import { fieldErrorMessages } from "./contact";

// Inputs chosen so that, between them, they trigger every rule in the schema.
const badValues = [
  undefined,
  null,
  42,
  "",
  "   ",
  "a",
  "not valid",
  "control\u0000character",
  "a".repeat(5000),
];

const fields = Object.keys(
  enquirySchema.shape,
) as (keyof typeof fieldErrorMessages)[];

// Compared both ways: no code is missing a message, and no message is for a
// code that can never appear (which would mean this test missed a rule, or
// the schema dropped one).
test.each(fields)("%s has a message for every code it can return", (field) => {
  const codes = new Set<string>();
  for (const value of badValues) {
    const result = parseEnquiry({ [field]: value });
    if (!result.success && result.fieldErrors[field]) {
      codes.add(result.fieldErrors[field]);
    }
  }

  expect([...codes].sort()).toEqual(
    Object.keys(fieldErrorMessages[field]).sort(),
  );
});

test("the limits named in the messages are the schema's limits", () => {
  for (const field of [
    "name",
    "email",
    "businessName",
    "description",
  ] as const) {
    expect(fieldErrorMessages[field]["too-long"]).toContain(
      enquiryLimits[field].max.toLocaleString("en-GB"),
    );
  }
});
