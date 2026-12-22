import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VISA_FACTS_CHECKED, destinationFor, ownRule, visaFactsDue } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { offerRow, type Offer } from "@/lib/offers";
import { movePlan, type MoveInput } from "@/lib/move-plan";

// the app's move plan showed £1,136 a month for a uk visa while our own guides had the current £1,203: a student who
// proved the old amount would have been refused (audit, 22 dec 2026). one can't change without the other now
const guides = readdirSync("src/content/guides").map((f) => readFileSync(`src/content/guides/${f}`, "utf8")).join("\n");

describe("the visa money is the same in the app and in the guides", () => {
  const says: [string, string | undefined, number, string][] = [
    ["United Kingdom", "Leeds", 10827, "£1,203"],
    ["United Kingdom", "London", 14130, "£1,570"],
    ["Canada", "Toronto", 23448, "$23,448"],
    ["Australia", "Sydney", 29710, "29,710"],
    ["Germany", "Berlin", 11904, "€11,904"],
    ["France", "Lyon", 10701.6, "€891.80"],
    ["Ireland", "Dublin", 10000, "€10,000"],
    ["Netherlands", "Delft", 14011.68, "€1,167.64"],
    ["New Zealand", "Auckland", 20000, "20,000"],
  ];
  it.each(says)("%s, %s: %d", (country, city, amount, printed) => {
    const l = destinationFor(country, city).living!;
    expect(l.amount).toBe(amount);
    expect(l.url).toMatch(/^https:\/\/[^ ]+/);
    expect(guides).toContain(printed);
  });
  it("no amount the governments have replaced", () => {
    const app = readFileSync("src/lib/destinations.ts", "utf8");
    for (const old of ["1136", "1,136", "1483", "1,483", "1,171", "1,529", "22895", "22,895", "1,130.77", "615 a month"]) expect(app, old).not.toContain(old);
  });
});

describe("places with their own amount", () => {
  it("a london school by its city, or its name when the city isn't known", () => {
    expect(destinationFor("United Kingdom", "Imperial College London").living!.amount).toBe(14130);
    expect(destinationFor("Canada", "London").living!.amount).toBe(23448); // ontario
  });
  it("quebec sets its own, and asks for a CAQ", () => {
    expect(ownRule(destinationFor("Canada"), "Montréal")).toMatch(/CAQ/);
    expect(ownRule(destinationFor("Canada"), "McGill University")).toMatch(/Quebec/);
    expect(ownRule(destinationFor("Canada"), "Toronto")).toBeNull();
  });
  it("offers are compared over twelve months, though the uk visa asks for nine", () => {
    const o = (country: string, city: string): Offer => ({ id: city, school: city, programme: "MSc", country, city, status: "admitted", verified: true, aidUsd: 0, tuitionUsd: 0, livingUsd: null, months: 12, acceptBy: null, startDate: null, usBlocked: false });
    expect(offerRow(o("United Kingdom", "Leeds"), "2026-12-22").living).toBe(Math.round((1203 * 12 * 1.29) / 100) * 100);
    expect(offerRow(o("United Kingdom", "London"), "2026-12-22").living).toBeGreaterThan(offerRow(o("United Kingdom", "Leeds"), "2026-12-22").living!);
  });
});

describe("the plan's proof-of-funds step", () => {
  const input = (country: string, city: string | null, school = "A University"): MoveInput => ({
    today: "2027-03-01", dest: { id: "a", school, programme: "MSc", country, city, status: "accepted", acceptBy: null, acceptedAt: "2027-02-01" }, startDate: "2027-09-20", orientationDate: null, arriveBy: null, months: 12, usBlocked: false, passportExpiry: "2030-01-01", docs: new Set(), marks: new Set(),
    funding: { planned: false, awardsChecked: false, gapUsd: null, hasWork: false, sponsorsAdded: 0, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: false },
    travel: { homeAirport: null, flightOptions: 0, cheapest: null, flightBooked: false, awaitingPayment: false, stayOptions: 0, pickup: null, pickupNote: null, housingDeadline: null, searching: false },
    settle: { packReady: false, guideReady: false, events: 0, careerReady: false }, practiced: false, visaAnswersReady: false,
  });
  const funds = (i: MoveInput) => movePlan(i).tasks.find((t) => t.key === "visa.funds")!;
  it("says how much, for that city, with the government's page", () => {
    expect(funds(input("United Kingdom", null, "King's College London")).detail).toMatch(/^GBP 14,130 .*£1,570/);
    expect(funds(input("United Kingdom", "Leeds")).detail).toMatch(/^GBP 10,827/);
    expect(funds(input("Netherlands", "Delft")).detail).toMatch(/^EUR 14,012/);
    expect(funds(input("Canada", "Montreal")).detail).toMatch(/Quebec sets its own/);
    expect(funds(input("United Kingdom", "Leeds")).official).toMatch(/gov\.uk/);
  });
  it("the dutch entry visa is collected after the permit is approved", () => {
    const t = movePlan(input("Netherlands", "Delft")).tasks;
    const at = (k: string) => t.find((x) => x.key === k)!.due!;
    expect(at("visa.collect") > at("visa.apply")).toBe(true);
  });
});

describe("the steps", () => {
  it("the dutch permit is the university's to apply for, and the entry visa is collected after it", () => {
    const s = visaSteps("Netherlands").steps;
    expect(s.map((x) => x.id)).toEqual(["funds", "apply", "granted", "collect"]);
    expect(s[1].label).toMatch(/can't apply yourself/);
  });
  it("every country's steps end in a decision and have links that are the government's or a school body's", () => {
    for (const c of ["United States", "United Kingdom", "Canada", "Australia", "France", "Netherlands", "Ireland", "New Zealand", "Germany", "China", "Ghana"]) {
      const s = visaSteps(c).steps;
      expect(s.some((x) => x.id === "granted"), c).toBe(true);
      for (const x of s) if (x.href) expect(x.href, c).toMatch(/\.gov|gouv\.fr|canada\.ca|ind\.nl|irishimmigration\.ie|auswaertiges-amt\.de|campusfrance\.org|fmjfee\.com/);
    }
  });
  it("asks for a fresh look after 45 days", () => {
    expect(visaFactsDue(VISA_FACTS_CHECKED)).toBe(false);
    expect(visaFactsDue("2027-03-01")).toBe(true);
  });
});
