import { describe, expect, it } from "vitest";
import { planFor } from "@/lib/app-plan";
import { leastDeveloped, waiverLine, wayIn } from "@/lib/fee-waiver";

// the kinds of sentence schools' pages carry, with made-up schools and people
const DAY = "2027-01-02";
const way = (note: string | null, citizenship = "Freedonian") => wayIn(note, { citizenship }, DAY).way;

describe("is there a way to have the fee waived?", () => {
  it("yes, by writing to them: hardship, case by case", () => {
    for (const s of ["Fee waivers are given for financial hardship.", "International students with limited financial resources may be eligible for an application fee waiver.", "The fee may be waived in some cases, on request.", "A fee-waiver page exists but was not fetched.", "US citizens only for the Graduate School's waivers. Non-US citizens (including this applicant) can request a departmental waiver."])
      expect([s, way(s)]).toEqual([s, "ask"]);
  });
  it("yes, in their form, where a letter isn't what they want", () => {
    for (const s of ["Fee waivers for financial hardship are available inside the portal.", "$75, non-refundable. Waived for alumni. Others can request a waiver through a form.", "A fee waiver can be requested on the payment page.", "Fee waivers are requested through the Common Application."])
      expect([s, way(s)]).toEqual([s, "form"]);
  });
  it("no: refused, for groups they aren't in, or already shut", () => {
    for (const s of ["The fee cannot be waived.", "Lakemoor does not offer application fee waivers.", "International applicants are not eligible for a fee waiver. Domestic applicants may request one.", "Waivers only for McNair Scholars, veterans and Peace Corps volunteers.", "Fee waivers are offered by invitation only.", "Need-based waivers are only for US citizens and permanent residents.", "Waiver requests accepted 2026-09-01 to 2026-11-15, first come, first served.", "The application fee is non-waivable."])
      expect([s, way(s)]).toEqual([s, "none"]);
  });
  it("without a letter: an event, or the school does it", () => {
    expect(way("Attending an information session gives a one-time application fee waiver.")).toBe("event");
    expect(way("The application fee (non-refundable) is waived for all applicants who apply for financial aid.")).toBe("automatic");
    expect(way("The $75 fee is waived for applicants who submit by the priority deadline.")).toBe("automatic");
  });
  it("depends on the passport when the rule does", () => {
    const rule = "The fee is waived for applicants whose citizenship is in one of the UN's least developed countries.";
    expect([way(rule, "Ethiopian"), way(rule, "Nigeria"), way(rule, "Uganda")]).toEqual(["automatic", "none", "automatic"]);
    expect(way("Nationals of least developed countries may request a waiver by email.", "Tanzanian")).toBe("ask");
    expect(way("Applicants from low-income countries get it waived. Other waiver requests can be made to the Admissions team.", "Nigerian")).toBe("ask");
    expect(["Nepali", "Sierra Leonean", "the Gambia", "DR Congo", "Ghanaian", "", null].map(leastDeveloped)).toEqual([true, true, true, true, false, false, false]);
  });
  it("isn't known when the pages said nothing, and says where an answer came from", () => {
    for (const s of ["Application fee and fee waiver not found.", "Fee waiver options: not found.", "The fee is $90.", "", null]) expect(way(s)).toBe("unknown");
    expect(wayIn("The fee is $90. Fee waivers for financial hardship are available. Ask admissions.", {}, DAY)).toEqual({ way: "ask", said: "Fee waivers for financial hardship are available." });
    expect(way("Confirm with admissions whether the fee can be waived.")).toBe("unknown"); // our advice, not their rule
  });
});

describe("the step it makes on an application", () => {
  const base = { status: "preparing", essaysTotal: 1, essaysApproved: 0, essaysWorking: false, attested: false, runnerStatus: null, runnerNote: null, openQuestions: 0, fee: 90, waiver: null, deadline: null };
  const step = (o: Partial<Parameters<typeof planFor>[0]>) => planFor({ ...base, ...o }).find((s) => s.key === "waiver");
  it("is there only when there's something to do about the fee", () => {
    expect(step({ way: "ask" })).toMatchObject({ label: "Ask the school to waive the $90 fee", who: "agents" });
    expect(step({ way: "form" })).toMatchObject({ who: "you", label: "Ask for the $90 fee to be waived, on their form" });
    expect(step({ way: "event" })).toMatchObject({ who: "you" });
    for (const way of ["none", "unknown", "automatic"] as const) expect(step({ way })).toBeUndefined();
    expect(step({ way: "ask", fee: 0 })).toBeUndefined();
    // one that was asked for stays on the list, whatever the rules say now
    expect(step({ way: "none", waiver: "requested" })).toMatchObject({ state: "done", detail: "asked, waiting for the school" });
  });
  it("shows the school's own words under the fee, and nothing when they don't help", () => {
    expect(waiverLine(wayIn("A fee waiver can be requested on the payment page.", {}, DAY))).toBe("A fee waiver can be requested on the payment page.");
    expect(waiverLine(wayIn("The fee cannot be waived.", {}, DAY))).toBeNull();
  });
});
