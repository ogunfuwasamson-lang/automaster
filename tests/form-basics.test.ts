import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BASICS, basicField, basicsMissing, basicsToAsk, birthdayProblem, YOUNGEST } from "@/lib/form-basics";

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
it("takes nobody younger than 16, and asks again for a birthday that can't be right", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  expect(["2010-12-26", "1996-03-14", "1925-01-01"].map((d) => birthdayProblem(d, now))).toEqual([null, null, null]);
  for (const d of ["2010-12-27", "2026-12-25", "2031-01-01"]) expect(birthdayProblem(d, now), d).toContain("16 and over");
  expect(birthdayProblem("1896-03-14", now)).toContain("check the year");
  // a calendar saved as it opened, on the day itself: asked for before signing, like one that was never given
  expect(basicsMissing({ ...full, date_of_birth: new Date().toISOString().slice(0, 10) })).toEqual(["date_of_birth"]);
});
it("the terms give the same age", () => {
  expect(readFileSync("src/app/terms/page.tsx", "utf8")).toContain(`people aged ${YOUNGEST} and over`);
});
