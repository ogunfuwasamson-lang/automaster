import { describe, expect, it } from "vitest";
import { codeIn, DIAL_FOR, maskEmail, phoneFrom, TEMPLATE_DEFS, TEMPLATES } from "@/lib/whatsapp-rules";

describe("phoneFrom: what they typed, as WhatsApp's number", () => {
  it("takes an international number as typed", () => {
    expect(phoneFrom("+234 803 123 4567", null)).toBe("2348031234567");
    expect(phoneFrom("+251 91 123 4567", "234")).toBe("251911234567");
    expect(phoneFrom("00234 803 123 4567", null)).toBe("2348031234567");
  });
  it("adds the calling code where they are to a local number", () => {
    expect(phoneFrom("0803 123 4567", DIAL_FOR.NG)).toBe("2348031234567");
    expect(phoneFrom("803-123-4567", DIAL_FOR.NG)).toBe("2348031234567");
    expect(phoneFrom("0911 234567", DIAL_FOR.ET)).toBe("251911234567");
  });
  it("keeps a number typed with the calling code but no +", () => {
    expect(phoneFrom("2348031234567", DIAL_FOR.NG)).toBe("2348031234567");
  });
  it("drops the trunk zero people often keep after the code", () => {
    expect(phoneFrom("+234 0803 123 4567", DIAL_FOR.NG)).toBe("2348031234567");
  });
  it("refuses what can't be a number", () => {
    expect(phoneFrom("", DIAL_FOR.NG)).toBeNull();
    expect(phoneFrom("12345", DIAL_FOR.NG)).toBeNull();
    expect(phoneFrom("0803 123 4567", null)).toBeNull();
    expect(phoneFrom("+1234567890123456", null)).toBeNull();
  });
});

describe("the Connect message", () => {
  const def = TEMPLATE_DEFS.find((t) => t.name === TEMPLATES.connect)!;
  it("is a utility template with one Connect button and an example per parameter", () => {
    expect(def.category).toBe("UTILITY");
    expect(def.quickReplies).toEqual(["Connect"]);
    expect(def.body.match(/\{\{\d\}\}/g)).toHaveLength(def.example.length);
    // Meta refuses a body that starts or ends with a parameter
    expect(def.body.trim().startsWith("{{")).toBe(false);
    expect(def.body.trim().endsWith("}}")).toBe(false);
  });
  it("links with the code its button carries back", () => {
    expect(codeIn("IVY-AB2CD")).toBe("IVY-AB2CD");
    expect(codeIn("sign:6f2e1800-7efa-4e49-ab00-e83ddc606639")).toBeNull();
  });
  it("shows enough of the email to recognise it", () => {
    expect(maskEmail("abebe.k@gmail.com")).toBe("ab•••@gmail.com");
    expect(maskEmail("nope")).toBe("");
  });
});
