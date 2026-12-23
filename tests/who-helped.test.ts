// what the applicant signs says AI helped, and the agents never answer for them about it (23 dec 2026)
import { expect, it } from "vitest";
import { ABOUT_HELP, CERTIFY } from "@/lib/fillsheet";
import { mapByRules } from "@/lib/runner-map";
import { ATTESTATION } from "@/lib/attest";

const sheet = (o: object = {}) => ({ fields: {}, essays: [], files: [], answers: [], attested: true, ...o }) as never;
const box = (label: string, s = sheet()) => mapByRules([{ id: "a", label, type: "checkbox" }] as never, s);

it("signs what happened", () => {
  expect(ATTESTATION).toContain("AI agents helped me write it");
  expect(ATTESTATION).not.toContain("own work");
  expect(ATTESTATION).toContain("the agents ask me first");
});
it("ticks an ordinary certification once they've signed", () => {
  for (const t of ["I certify that the information provided is true and complete", "I declare that all statements are accurate", "I confirm I have read the email and mail policy"]) {
    expect(ABOUT_HELP.test(t)).toBe(false);
    if (CERTIFY.test(t)) expect(box(t).fills).toEqual([expect.objectContaining({ action: "check" })]);
  }
});
it("leaves anything about AI or outside help to them", () => {
  for (const t of [
    "I certify that I have not used artificial intelligence to write my statement",
    "I confirm that no AI tools were used in this application",
    "I declare that my essays were written without assistance",
    "I certify that this application was not completed by a consultant or third party",
    "I did not use ChatGPT",
    "I confirm that I am not using an education agent",
  ]) expect([t, box(t).fills]).toEqual([t, [expect.objectContaining({ action: "skip" })]]);
});
