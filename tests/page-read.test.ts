import { describe, expect, it } from "vitest";
import { changed, newRounds, type DatesSaid } from "@/lib/dates-read";
import type { Round } from "@/lib/deadline";
import { pageFacts } from "@/lib/page-facts";
import { aboutIt, ownPages, ruleLinks } from "@/lib/page-links";
import { merge, nextDay, toRead, type Due } from "@/lib/page-read";
import { emptyProfile, type Profile } from "@/lib/profile";
import { blanks, noteOf, stillUnknown, type Settled } from "@/lib/still-unknown";

// a school's own pages, read again without a model (made-up schools)
const DAY = "2027-01-02";
const html = (title: string, ...lines: string[]) => `<html><head><title>${title}</title></head><body><h1>${title}</h1>${lines.map((l) => `<p>${l}</p>`).join("")}</body></html>`;

describe("which pages are read", () => {
  it("only the school's own, the programme's first", () => {
    expect(ownPages("https://www.lakemoor.edu/msc-finance", ["https://www.mastersportal.com/x", "https://admissions.lakemoor.edu/english", "https://www.lakemoor.edu/fees.pdf", "https://www.lakemoor.edu/msc-finance#apply"], [])).toEqual(["https://www.lakemoor.edu/msc-finance", "https://admissions.lakemoor.edu/english"]);
    expect(ownPages(null, ["https://www.mastersportal.com/x", "https://www.lakemoor.edu/msc-finance"], ["lakemoor.edu"])).toEqual(["https://www.lakemoor.edu/msc-finance"]);
    expect(ownPages(null, ["https://www.mastersportal.com/x"], [])).toEqual([]);
  });
  it("knows a programme's page from the school's", () => {
    expect(aboutIt(html("MSc Finance and Technology | Lakemoor"), "MSc Finance and Technology")).toBe(true);
    expect(aboutIt(html("English language requirements"), "MSc Finance and Technology")).toBe(false);
    expect(aboutIt(html("Full-time MBA: admissions"), "Master of Business Administration")).toBe(true);
    expect(aboutIt(html("Lakemoor University"), "MSc")).toBe(false); // nothing of its own to go by
  });
  it("follows the links that lead to its rules, and no others", () => {
    const page = `<a href="/entry-requirements">Entry requirements</a><a href="/english">English language requirements</a><a href="/news/deadlines">News: deadlines</a><a href="/undergraduate/requirements">Undergraduate requirements</a><a href="https://elsewhere.com/requirements">Requirements</a><a href="/guide.pdf">Requirements (PDF)</a><a href="/how-to-apply">How to apply</a>`;
    expect(ruleLinks(page, "https://www.lakemoor.edu/msc-finance", "master", [])).toEqual(["https://www.lakemoor.edu/english", "https://www.lakemoor.edu/entry-requirements"]);
    expect(ruleLinks(page, "https://www.lakemoor.edu/msc-finance", "master", ["https://www.lakemoor.edu/english"], 1)).toEqual(["https://www.lakemoor.edu/entry-requirements"]);
  });
});

describe("what the pages say together", () => {
  const own = { url: "https://lakemoor.edu/msc-finance", about: true, facts: pageFacts(html("MSc Finance", "Application deadline: 15 January 2027", "You need a 2:1 honours degree.")) };
  const school = { url: "https://lakemoor.edu/requirements", about: false, facts: pageFacts(html("Requirements", "IELTS 6.5 overall.", "GRE scores are not required.", "You need a 2:2 honours degree.")) };
  it("takes the English rules from anywhere, and its grades and tests only from its own page", () => {
    const r = merge([own, school], null, DAY);
    expect(r.ielts).toMatchObject({ v: 6.5, url: school.url });
    expect(r.grade).toMatchObject({ v: { cls: "upper" }, url: own.url });
    expect(r.test).toBeUndefined();
  });
  it("says whether the day we hold is still there", () => {
    expect(merge([own], "2027-01-15", DAY).seen).toEqual({ date: "2027-01-15", on: true });
    expect(merge([own], "2027-01-31", DAY).seen).toEqual({ date: "2027-01-31", on: false });
    expect(merge([school], "2027-01-31", DAY).seen).toBeNull(); // it prints no dates: that says nothing
    expect(merge([own], null, DAY).seen).toBeNull();
  });
  it("isn't put off by last year's dates", () => {
    const old = { ...own, facts: pageFacts(html("MSc Finance", "The deadline was 15 January 2026.")) };
    expect(merge([old], "2027-01-31", DAY)).toMatchObject({ dates: [], seen: null });
  });
  it("has a key that changes only when the dates do", () => {
    expect(merge([own], null, DAY).key).toBe(merge([own, school], null, DAY).key);
    expect(merge([{ ...own, facts: pageFacts(html("MSc Finance", "Application deadline: 4 January 2027")) }], null, DAY).key).not.toBe(merge([own], null, DAY).key);
  });
  it("looks for the next day we hold", () => {
    expect(nextDay([{ date: "2026-12-01" }, { date: "2027-03-01" }, { date: "2027-01-15" }, { date: "" }], DAY)).toBe("2027-01-15");
    expect(nextDay(null, DAY)).toBeNull();
  });
});

describe("when a page is due a look", () => {
  const due = (o: Partial<Due> & { id: string }): Due => ({ next: null, read: null, ...o });
  it("is every week when it closes soon, every month otherwise, and the nearest first", () => {
    const rows = [
      due({ id: "far", next: "2027-06-01", read: "2026-12-20" }),
      due({ id: "soon", next: "2027-01-20", read: "2026-12-25" }),
      due({ id: "just", next: "2027-01-10", read: "2026-12-30" }),
      due({ id: "new", next: "2027-05-01" }),
      due({ id: "new-soon", next: "2027-01-15" }),
      due({ id: "old", read: "2026-11-20" }),
    ];
    expect(toRead(rows, DAY, 10)).toEqual(["new-soon", "new", "soon", "old"]);
    expect(toRead(rows, DAY, 1)).toEqual(["new-soon"]);
  });
  it("is once a month for a site that won't answer", () => {
    expect(toRead([due({ id: "no", next: "2027-01-20", read: "2026-12-20", refused: true })], DAY, 10)).toEqual([]);
  });
});

describe("dates that have moved", () => {
  const printed = pageFacts(html("x", "International applicants: apply by 4 January 2027", "Round 2 deadline: 1 March 2027")).dates;
  const held: Round[] = [{ round: "International", date: "2027-01-15", notes: "From the programme page.", intake: "Fall 2027" }, { round: "Scholarships", date: "2027-02-01", notes: "" }, { round: "Round 2", date: "2027-03-01", notes: "" }];
  const said = (o: Partial<DatesSaid> = {}): DatesSaid => ({
    rounds: [{ round: "International", date: "2027-01-04", intake: "Fall 2027", funding_priority: "unknown", notes: "" }, { round: "Round 2", date: "2027-03-01", intake: "", funding_priority: "unknown", notes: "" }],
    stored: [{ round: "International", now: "replaced" }, { round: "Scholarships", now: "not_mentioned" }, { round: "Round 2", now: "same" }],
    ...o,
  });
  it("takes the page's day over ours, and keeps one it doesn't mention as one to check", () => {
    const next = newRounds(held, said(), printed, DAY)!;
    expect(next.map((r) => [r.round, r.date])).toEqual([["International", "2027-01-04"], ["Scholarships", "2027-02-01"], ["Round 2", "2027-03-01"]]);
    expect(next[1].notes).toBe("Unconfirmed: not on the page on 2027-01-02.");
    expect(changed(held, next)).toBe(true);
  });
  it("never takes a day the page didn't print", () => {
    expect(newRounds(held, said({ rounds: [{ round: "International", date: "2027-01-31", intake: "", funding_priority: "unknown", notes: "" }] }), printed, DAY)).toBeNull();
    expect(newRounds(held, said({ rounds: [] }), printed, DAY)).toBeNull();
  });
  it("knows when nothing has changed", () => {
    const now = [{ round: "International", date: "2027-01-04", notes: "" }, { round: "Round 2", date: "2027-03-01", notes: "" }];
    expect(changed(now, newRounds(now, said({ stored: [{ round: "International", now: "same" }, { round: "Round 2", now: "same" }] }), printed, DAY)!)).toBe(false);
  });
});

describe("what a check has to settle", () => {
  const who = (route: "test" | "waiver" | null, level: "masters" | "undergraduate" = "masters"): Profile => ({ ...emptyProfile(), english: { route, notes: null }, goals: { ...emptyProfile().goals, study_level: level } });
  const facts = (o: Partial<Settled> = {}): Settled => ({ test_policy: "not_required", english_moi_waiver: "unknown", ielts_min: "6.5", toefl_min: "", deadlines: [{ round: "Deadline", date: "2027-03-01" }], ...o });
  it("is clear when the test rule, the date and the English proof are known", () => {
    expect(stillUnknown(who("test"), facts())).toEqual([]);
    expect(stillUnknown(who("waiver"), facts({ ielts_min: "", english_moi_waiver: "accepted" }))).toEqual([]);
    expect(stillUnknown(who("test"), facts({ deadlines: [{ round: "rolling admission", date: "" }] }))).toEqual([]);
    expect(stillUnknown(who("test", "undergraduate"), facts({ test_policy: "unknown", region: "uk", program_name: "BSc Economics" }))).toEqual([]);
  });
  it("names what isn't", () => {
    expect(stillUnknown(who("test"), facts({ test_policy: "unknown", ielts_min: "", deadlines: [] }))).toEqual(["test", "date", "english"]);
    expect(stillUnknown(who("test"), facts({ ielts_min: "", english_moi_waiver: "accepted" }))).toEqual(["english"]); // a letter isn't their way
  });
  it("is filled in only where nothing was known, with the school's own sentence", () => {
    const read = { ielts: { v: 7, said: "IELTS 7.0 overall." }, test: { v: "not_required" as const, said: "No GRE needed." }, grade: { v: { cls: "upper" as const }, said: "A 2:1." } };
    expect(blanks({ test_policy: "unknown", english_moi_waiver: "unknown", ielts_min: null, toefl_min: null }, read)).toEqual({ test_policy: "not_required", ielts_min: 7, grade: { cls: "upper" }, notes: { test: "No GRE needed.", english: "IELTS 7.0 overall." } });
    expect(blanks({ test_policy: "required", english_moi_waiver: "accepted", ielts_min: 6.5, toefl_min: null, grade: { four: 3 } }, read)).toBeNull();
    expect(noteOf("Not found on the page.", "No GRE needed.")).toBe("No GRE needed.");
    expect(noteOf("Waived for graduates of this university.", "No GRE needed.")).toBe("Waived for graduates of this university.");
  });
});
