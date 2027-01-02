import { describe, expect, it } from "vitest";
import { agentLines } from "@/lib/app/agent-lines";
import { pieces, type Mark } from "@/lib/essay-marks";
import { fitWords } from "@/lib/fit-words";
import { formWords, type FormState } from "@/lib/form-words";
import { YOURS, type Stage } from "@/lib/portal-progress";

// the words on an application's own page, and the marks in an essay. the school here is made up

const stages: Stage[] = [
  { key: "portal", label: "Found", state: "done" },
  { key: "form", label: "Form", state: "now", detail: "page 2 of 6" },
  { key: "submitted", label: "Submitted", state: "next" },
] as Stage[];
const at = (o: Partial<FormState> = {}) => formWords({ runnerStatus: "running", reason: null, school: "Kingsbridge", fee: 90, sentence: "The agents are filling in the form.", stages, ours: false, paused: false, pausedAll: false, resting: false, ...o });

describe("what a signed application's page says about the form", () => {
  it("says what the agents are doing, and where on the form they are", () => {
    expect(at()).toMatchObject({ heading: "Filling in the application form", caption: "Page 2 of 6", line: "The agents are filling in the form.", working: true, theirs: false });
  });
  it("names the applicant's step as something to do", () => {
    expect(at({ runnerStatus: "needs_you", reason: "missing" })).toMatchObject({ heading: "Add a few details to your profile", caption: "Details", theirs: true });
    expect(at({ runnerStatus: "needs_you", reason: "payment" }).heading).toBe("Pay the $90 application fee");
    expect(at({ runnerStatus: "needs_you", reason: "payment", fee: null }).heading).toBe("Pay the application fee");
    expect(at({ runnerStatus: "needs_you", reason: "something new" }).heading).toBe("One step needs you");
    // every stop that can be theirs has words of its own
    expect([...YOURS].filter((reason) => at({ runnerStatus: "needs_you", reason }).heading === "One step needs you")).toEqual([]);
  });
  it("never shows a stop on our side as the applicant's", () => {
    const p = at({ runnerStatus: "needs_you", reason: "captcha", ours: true });
    expect(p).toMatchObject({ heading: "Ivyward is on it", caption: "We're on it", theirs: false });
    expect(p.line).not.toMatch(/your own browser/);
  });
  it("says it's paused before anything else", () => {
    expect(at({ pausedAll: true, runnerStatus: "needs_you", reason: "missing" })).toMatchObject({ heading: "Your agents are paused", caption: "Stopped here", stopped: true });
    expect(at({ paused: true }).heading).toBe("This application is paused");
  });
});

describe("the marks in an essay", () => {
  const text = "I grew the branch from two people to nine.\n\nThat is why I want to study here.";
  it("marks only words that are in the text, a paragraph at a time", () => {
    const marks: Mark[] = [{ text: "from two people to nine", kind: "fact", from: "Your CV" }, { text: "words that aren't there", kind: "note" }, { text: "why I want to study here", kind: "note" }];
    expect(pieces(text, marks)).toEqual([
      [{ text: "I grew the branch " }, { text: "from two people to nine", kind: "fact", from: "Your CV" }, { text: "." }],
      [{ text: "That is " }, { text: "why I want to study here", kind: "note" }, { text: "." }],
    ]);
  });
  it("never doubles the words where two marks overlap: what to change wins", () => {
    const p = pieces("I led the team for three years.", [{ text: "led the team for three years", kind: "fact" }, { text: "led the team", kind: "note" }]);
    expect(p[0].map((x) => x.text).join("")).toBe("I led the team for three years.");
    expect(p[0].filter((x) => x.kind)).toEqual([{ text: "led the team", kind: "note" }]);
  });
  it("gives the whole essay back when there is nothing to mark", () => {
    expect(pieces(text, []).map((p) => p.map((x) => x.text).join(""))).toEqual(text.split("\n\n"));
  });
});

it("says a fit in words, and never guesses one", () => {
  expect([9, 8, 7, 5, 3].map(fitWords)).toEqual(["A strong fit", "A strong fit", "A good fit", "A stretch", "A long shot"]);
  expect([null, 0].map(fitWords)).toEqual(["Not scored yet", "Not scored yet"]);
});

describe("what the agents are doing", () => {
  const school = { short: "Concordia" } as never;
  const form = (status: string, app: object = {}) => agentLines([{ agent: "runner", task: "run", status, applicationId: "a" }], [{ id: "a", school, ...app }])[0].detail;
  // "Just started" was under every form that waited its turn, even while the agents rested
  it("only calls a form started once it is", () => {
    expect(form("queued")).toBeNull();
    expect(form("running")).toBe("Just started");
    expect(form("queued", { at: 2, of: 6 })).toBe("Page 2 of 6");
  });
});
