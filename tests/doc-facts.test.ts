import { describe, expect, it, vi } from "vitest";
import { foundIn, readIn } from "@/lib/doc-facts";
import type { WirePatch } from "@/lib/profile";

vi.mock("server-only", () => ({}));

// what the intake agent pulled out of a made-up applicant's papers
const none: WirePatch = { facts: [], lists: [], education: [], work: [], tests: [], stories: [] };
const cv: WirePatch = {
  ...none,
  facts: [{ field: "identity.full_name", value: "Ada Okafor" }],
  lists: [{ field: "skills", values: ["Negotiation", "pricing", " SQL "] }],
  work: [
    { company: "Marketlane", role: "Partnerships Associate", start: "2017", end: "2019-03", location: "Lagos", highlights: [] },
    { company: "Marketlane", role: "Partnerships Lead", start: "2019-04", end: "", location: "Lagos", highlights: [] },
  ],
  education: [{ institution: "Eastgate University", degree: "BSc", field: "Economics", country: "Nigeria", start: "2012", end: "2016", grade: "Second Class Upper", gpa: "4.21", gpa_scale: "5.0" }],
  stories: [{ title: "a backup line for payments", summary: "x", metrics: ["340 merchants"] }],
};

describe("what a document said", () => {
  it("is told the way a person would check it: now first, then before", () => {
    expect(readIn(cv).slice(0, 6)).toEqual([
      { label: "Work", value: "Partnerships Lead, Marketlane, 2019 to now" },
      { label: "Before that", value: "Partnerships Associate, Marketlane, 2017 to 2019" },
      { label: "Degree", value: "BSc Economics" },
      { label: "Average", value: "4.21 out of 5" },
      { label: "Finished", value: "2016" },
      { label: "From", value: "Eastgate University" },
    ]);
    expect(readIn(cv).at(-1)).toEqual({ label: "Skills", value: "Negotiation, pricing, SQL" });
  });
  it("keeps a grade as it's written when there's no scale, and never says a field twice", () => {
    const t = readIn({ ...none, education: [{ institution: "Eastgate University", degree: "Bachelor of Economics", field: "Economics", country: "", start: "", end: "", grade: "Second Class Upper", gpa: "", gpa_scale: "" }] });
    expect(t).toEqual([{ label: "Degree", value: "Bachelor of Economics" }, { label: "Average", value: "Second Class Upper" }, { label: "From", value: "Eastgate University" }]);
  });
  it("says nothing about what isn't there", () => expect(readIn(none)).toEqual([]));
  it("tells a test's score", () => expect(readIn({ ...none, tests: [{ name: "IELTS", status: "taken", score: "7.5", date: "2026-05" }, { name: "GMAT", status: "not_planned", score: "", date: "" }] })).toEqual([{ label: "IELTS", value: "7.5, 2026-05" }, { label: "GMAT", value: "not planned" }]));
});

describe("what stands out the moment it's read", () => {
  const now = new Date("2026-12-01T19:00:00Z");
  it("is the agent's own lines, short ones only", () => expect(foundIn(["Nine years in payments.", " 340 merchants signed  in nine months ", "a sentence that goes on for much longer than anybody would read in passing", ""], cv, now)).toEqual(["Nine years in payments", "340 merchants signed in nine months"]));
  it("or what its dates and grades add up to", () => expect(foundIn([], cv, now)).toEqual(["Nine years of work", "A backup line for payments", "BSc Economics, 4.21 out of 5"]));
  it("and nothing at all when there's nothing", () => expect(foundIn([], none, now)).toEqual([]));
});

describe("a document's page", async () => {
  const { readOf } = await import("@/lib/app/you");
  it("shows the facts kept with it", () => expect(readOf({ kind: "cv", summary: "CV, 2 roles", issues: ["The end date of the first role is cut off"], found: ["Nine years in payments"], read: readIn(cv).slice(2, 4) })).toEqual({
    facts: [{ label: "Degree", value: "BSc Economics" }, { label: "Average", value: "4.21 out of 5" }],
    found: ["Nine years in payments"],
    issues: ["The end date of the first role is cut off"],
  }));
  it("shows the agent's line for one read before they were kept", () => expect(readOf({ kind: "cv", summary: "CV, 2 roles 2017-2026", issues: [] })).toEqual({ facts: [{ label: "In short", value: "CV, 2 roles 2017-2026" }], found: [], issues: [] }));
  it("shows an admission letter's own fields", () => expect(readOf({ offer: { school: "Halden University", intake: "September 2027" } }).facts).toEqual([{ label: "School", value: "Halden University" }, { label: "Intake", value: "September 2027" }]));
  it("never shows an error as a fact", () => expect(readOf({ error: "ENOENT", unreadable: true })).toEqual({ facts: [], found: [], issues: [] }));
});
