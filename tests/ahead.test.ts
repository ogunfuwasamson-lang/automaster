import { describe, expect, it } from "vitest";
import { aheadFor, aheadHome, aheadId, aheadPlan, around, goingTo, startOf, type Who } from "@/lib/ahead";
import { destinationFor } from "@/lib/destinations";
import { emptyProfile, type Profile } from "@/lib/profile";

const TODAY = "2027-01-02";
const who: Who = { citizenship: "Ghana" };
const plan = (country: string, more: { place?: string; term?: string; who?: Who; today?: string } = {}) => aheadPlan(country, { term: "fall-2027", today: TODAY, who, ...more })!;
const keys = (p: ReturnType<typeof plan>) => p.steps.map((s) => s.key);
const day = (p: ReturnType<typeof plan>, key: string) => p.steps.find((s) => s.key === key)?.day;

describe("the visa and the money, before there's an offer", () => {
  it("works back from when courses there usually start, and never claims more than the part of a month", () => {
    const p = plan("United Kingdom");
    expect(p).toMatchObject({ id: "uk", country: "the United Kingdom", visa: "UK Student visa", start: "mid September 2027", blocked: null, free: false });
    expect(keys(p)).toEqual(["visa.passport", "visa.funds", "visa.doc", "visa.tb", "visa.apply", "visa.granted", "travel.flight", "start"]);
    for (const s of p.steps) expect(s.when).toMatch(/^(Now|By (early|mid|late) [A-Z][a-z]+|Around (early|mid|late) [A-Z][a-z]+)$/);
    const dated = p.steps.slice(1).map((s) => s.day!);
    expect([...dated].sort()).toEqual(dated);
  });
  it("asks for the money a month before applying, where it has to have sat in the account for 28 days", () => {
    const p = plan("United Kingdom");
    const gap = (Date.parse(day(p, "visa.apply")!) - Date.parse(day(p, "visa.funds")!)) / 86_400_000;
    expect(gap).toBeGreaterThanOrEqual(28);
    const uk = destinationFor("United Kingdom").living!;
    expect(p.money).toMatchObject({ amount: `£${uk.amount.toLocaleString("en-GB")}`, url: uk.url });
    expect(plan("United Kingdom", { place: "University College London" }).money!.amount).not.toBe(p.money!.amount); // London asks for more
  });
  it("gives the amount in the government's own money, and none where nobody sets one", () => {
    expect(plan("Canada").money!.amount).toMatch(/^CA\$/);
    expect(plan("Germany").money!.amount).toMatch(/^€/);
    expect(plan("Canada", { place: "McGill University" }).money).toMatchObject({ amount: null, note: expect.stringContaining("Quebec sets its own amount") });
    expect(plan("United States").money).toMatchObject({ amount: null, usd: null, note: expect.stringContaining("I-20") });
    expect(plan("Japan")).toMatchObject({ id: "jp", country: "Japan", money: { amount: null } });
  });
  it("gives each official page once, on the step that's done there or beside the amount", () => {
    for (const c of ["United Kingdom", "Canada", "United States", "Germany", "Australia", "France", "Netherlands", "Ireland", "New Zealand", "Japan"]) {
      const p = plan(c), links = [p.money?.url, ...p.steps.filter((s) => s.away).map((s) => s.href)].filter(Boolean);
      expect(new Set(links).size, c).toBe(links.length);
      expect(p.steps.every((s) => !s.href === !s.cta), c).toBe(true);
    }
    expect(plan("United Kingdom").steps.find((s) => s.key === "visa.apply")!.href).toBe("https://www.gov.uk/student-visa");
    expect(plan("United States").steps.find((s) => s.key === "visa.interview")!.href).toContain("travel.state.gov");
  });
  it("words the waits and the tuition for the country", () => {
    const apply = (c: string) => plan(c).steps.find((s) => s.key === "visa.apply")!.detail;
    expect(apply("Canada")).toBe("Plan on about 3 weeks for an appointment and 8 weeks to decide. The official page has today's times.");
    expect(apply("Australia")).toBe("Plan on about 6 weeks for a decision. The official page has today's times.");
    expect(apply("Japan")).toContain("The embassy's own page has today's times.");
    expect(plan("Canada").money!.note).toBe("For one person for a year, on top of tuition and travel."); // tuition is said once
    expect(plan("Germany").money!.note).toContain("If your course charges tuition, that comes on top."); // most charge none
    expect(plan("Netherlands").steps.find((s) => s.key === "visa.funds")!.title).toContain("for the university to check");
  });
  it("starts with the passport, until its date is on file and long enough", () => {
    expect(plan("Canada").steps[0]).toMatchObject({ key: "visa.passport", href: "/profile/chapters/basics", away: false });
    expect(keys(plan("Canada", { who: { ...who, passportExpiry: "2034-05-01" } }))).not.toContain("visa.passport");
    expect(plan("Canada", { who: { ...who, passportExpiry: "2027-12-01" } }).steps[0].title).toContain("Renew your passport");
  });
  it("says so when no visa is needed, or none is being given", () => {
    const eu = plan("Germany", { who: { citizenship: "Italian" } });
    expect(eu).toMatchObject({ free: true, money: null });
    expect(keys(eu)).toEqual(["visa.passport", "travel.flight", "start"]);
    const us = plan("United States", { who: { citizenship: "Nigeria" } });
    expect(us.steps).toEqual([]);
    expect(us.blocked).toContain("suspended");
    expect(plan("United States", { who: { citizenship: "Nigeria", otherCitizenship: "Ireland" } }).blocked).toBeNull();
  });
  it("says now for what can't wait, and takes the next start when the term has gone", () => {
    const soon = plan("United Kingdom", { today: "2027-07-20" });
    expect(soon.steps.filter((s) => s.when === "Now").map((s) => s.key)).toEqual(["visa.passport", "visa.funds", "visa.doc", "visa.tb"]);
    // the money goes in today at the earliest, and they can apply once it has been there for 28 days
    expect(soon.steps.find((s) => s.key === "visa.apply")).toMatchObject({ day: "2027-08-17", when: "By mid August" });
    expect(startOf("United Kingdom", { season: "Fall", year: 2026 }, TODAY)).toBe("2027-09-20");
    expect(startOf("Australia", { season: "Spring", year: 2027 }, TODAY)).toBe("2027-02-24");
    expect([around("2027-06-03", TODAY), around("2028-02-24", TODAY), around("2027-09-20")]).toEqual(["early June", "late February 2028", "mid September 2027"]);
  });
  it("has nothing to say about a place it can't name", () => {
    expect(aheadPlan("Europe", { today: TODAY, who })).toBeNull();
  });
});

describe("where they're going, as far as they've said", () => {
  const a = (country: string | null, status: string, place?: string) => ({ country, status, place });
  it("goes by how far along each application is, then by how many", () => {
    expect(goingTo([a("Canada", "shortlisted"), a("Canada", "shortlisted"), a("United States", "shortlisted"), a("UK", "submitted", "King's College London"), a("France", "dropped"), a(null, "submitted")], ["canada"])).toEqual([
      { country: "UK", place: "King's College London" },
      { country: "Canada", place: null },
      { country: "United States", place: null },
    ]);
  });
  it("falls back on the places they chose, when those are one country", () => {
    expect(goingTo([], ["europe", "uk", "canada"])).toEqual([{ country: "United Kingdom", place: null }, { country: "Canada", place: null }]);
    expect(goingTo([], null)).toEqual([]);
  });
});

describe("the timelines for one student", () => {
  const profile: Profile = { ...emptyProfile() };
  profile.identity = { ...profile.identity, citizenship: "Nigerian" };
  profile.goals = { ...profile.goals, target_term: "Fall 2027" };
  const at = (country: string, status = "shortlisted") => ({ country, status, place: null });
  const four = [at("United States", "preparing"), at("Canada", "preparing"), at("United Kingdom"), at("Germany"), at("Germany")];
  const facts = { apps: four, profile, details: {} as Record<string, string | null>, today: TODAY };

  it("puts a country they can go to first, and keeps to three", () => {
    expect(aheadFor(facts).map((p) => [p.id, !!p.blocked])).toEqual([["canada", false], ["germany", false], ["us", true]]);
  });
  it("adds the one an application's page asked for", () => {
    expect(aheadId("United Kingdom")).toBe("uk");
    expect(aheadId("Japan")).toBe("jp");
    expect(aheadId("Europe")).toBeNull();
    expect(aheadFor(facts, "uk").map((p) => p.id)).toEqual(["canada", "germany", "uk", "us"]);
    expect(aheadFor(facts, "jp").map((p) => p.id)).toEqual(["canada", "germany", "us"]); // nothing of theirs is there
  });
  it("gives the home page one line, and the steps of the next weeks that have a day", () => {
    expect(aheadHome(aheadFor(facts), TODAY)).toEqual({ title: "Your visa and money for Canada", line: "Check your passport now. Have the money to show by late April", soon: [] });
    const spring = aheadHome(aheadFor({ ...facts, today: "2027-04-10", details: { passport_expiry: "2035-01-01" } }), "2027-04-10")!;
    expect(spring.line).toBe("Have the money to show by late April");
    expect(spring.soon.map((s) => [s.key, s.when])).toEqual([["visa.funds", "By late April"], ["visa.doc", "By mid May"], ["visa.apply", "By mid May"]]);
    expect(aheadHome(aheadFor({ ...facts, apps: [at("United States", "preparing")] }), TODAY)).toBeNull(); // nothing they can do there
    expect(aheadHome([], TODAY)).toBeNull();
  });
});
