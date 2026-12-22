import { expect, it } from "vitest";
import { BASICS, basicField, basicsMissing, basicsToAsk } from "@/lib/form-basics";

const full = { legal_first_name: "Ada", legal_last_name: "Obi", date_of_birth: "2000-01-02", phone: "+234 803 555 0100", address_line1: "1 Marina", city: "Lagos", country: "Nigeria" };
it("every basic is a real profile field", () => {
  for (const b of BASICS) expect(basicField(b.key), b.key).toBeTruthy();
});
it("asks for what's missing, once", () => {
  expect(basicsMissing({})).toHaveLength(7);
  expect(basicsMissing({ ...full, date_of_birth: " " })).toEqual(["date_of_birth"]);
  // gender is offered in the same step, never a step of its own
  expect(basicsToAsk({ ...full, date_of_birth: null })).toEqual(["date_of_birth", "gender"]);
  expect(basicsToAsk(full)).toEqual([]);
});
