import { describe, expect, it } from "vitest";
import { displayPhone, formatPhoneInput, normalizePhone } from "./phone";

describe("US phone numbers", () => {
  it.each([["", ""], ["870", "(870"], ["870423", "(870) 423"], ["8704232037", "(870) 423-2037"]])("formats partial input %s", (input, expected) => {
    expect(formatPhoneInput(input)).toBe(expected);
  });
  it.each(["8704232037", "+1 (870) 423-2037", "870.423.2037"])("normalizes %s", (input) => {
    expect(normalizePhone(input)).toBe("(870) 423-2037");
  });
  it.each(["", "870423", "28704232037", "870423203712"])("rejects incomplete or unsupported numbers: %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
  it("preserves incomplete legacy values for display", () => {
    expect(displayPhone("Call office")).toBe("Call office");
  });
});
