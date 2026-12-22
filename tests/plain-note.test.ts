import { describe, expect, it } from "vitest";
import { plainNote } from "@/lib/plain-note";

describe("the agents' notes, in the app's words", () => {
  const cases: [string, string][] = [
    ["the portal rejected the saved password. Reset it on the portal and save the new one under Portal logins", "the school's site rejected the saved password. Reset it on the school's site and save the new one under School logins"],
    ["this portal blocks cloud browsers. Open the live browser to get past the check yourself, or let it run in your Chrome", "this school's site blocks our browser. Open the live browser to get past the check yourself, or let it run in your Chrome"],
    ["couldn't find the application portal for this program", "couldn't find the application form for this programme"],
    ["waiting for you to create the portal account", "waiting for you to create the account on the school's site"],
    ['Please select the date of birth and press Continue."}', "Please select the date of birth and press Continue."],
  ];
  it.each(cases)("%s", (from, to) => expect(plainNote(from)).toBe(to));
  it("leaves nothing as nothing", () => {
    expect(plainNote(null)).toBeNull();
    expect(plainNote("")).toBeNull();
  });
  it("says it once, however often it's applied", () => {
    for (const [from] of cases) expect(plainNote(plainNote(from))).toBe(plainNote(from));
  });
});
