// the one deadline picker (lib/deadline), on rounds real applications had on file. most of these showed the wrong date
// before (audit, 22 dec 2026)
import { describe, expect, it } from "vitest";
import { closedLine, fromAbroad, pickDeadline, redate, signedBucket, usableDates, type Round } from "@/lib/deadline";

const TODAY = "2026-12-22";
const r = (round: string, date: string, notes = "", intake: string | null = null, funding_priority = "unknown"): Round => ({ round, date, notes, intake, funding_priority });
const fall = { term: "fall-2027", citizenship: "Nigeria" };
const pick = (rounds: Round[], who = fall, place: { country?: string; region?: string } = { country: "United States" }, today = TODAY) => pickDeadline(rounds, today, who, place);
const dateFor = (...a: Parameters<typeof pick>) => {
  const p = pick(...a);
  return p.state === "open" ? p.date : p.state;
};

describe("rounds that are for somebody else", () => {
  it("stony brook: not the spring round, nor the one for home students", () => {
    expect(
      dateFor([
        r("Spring 2027 - International", "2026-10-01", "Already passed as of 2026-11-10.", null, "no"),
        r("Spring 2027 - Domestic", "2026-12-01", "Not applicable to the applicant.", null, "no"),
        r("Fall 2027 - International and domestic", "2027-03-15", "Applicant's intake. Rolling decisions start 2027-02-15.", null, "no"),
      ]),
    ).toBe("2027-03-15");
  });
  const ETH = [
    r("Window 1 (international Bachelor's, mandatory for applicant)", "2026-11-30", "Window open 2026-11-01 to 2026-11-30. This is the priority round and ESOP requires applying in this window.", null, "yes"),
    r("Window 2 (Swiss Bachelor's only)", "2027-04-30", "Window 2026-04-01 to 2027-04-30 is for Swiss Bachelor's only, so not usable by the applicant.", null, "no"),
  ];
  it("eth zurich: closed, not open until april", () => {
    expect(pick(ETH, fall, { country: "Switzerland" })).toMatchObject({ state: "closed", date: "2026-11-30", later: null });
    // the same school under its other names on file
    expect(pick([r("1", "2026-11-30", "Mandatory for international bachelor's holders; open to all.", "Autumn 2027", "yes"), r("2", "2027-04-30", "Swiss bachelor's only; not open to non-Swiss bachelor's, even with a Swiss master's.", "Autumn 2027", "no")], fall, { country: "Switzerland" }).state).toBe("closed");
    expect(pick([r("Round 1 (international bachelor's)", "2026-11-30", "Mandatory for applicants with a non-Swiss bachelor's", null, "yes"), r("Round 2 (Swiss bachelor's only)", "2027-04-30")], fall, { country: "Switzerland" }).state).toBe("closed");
  });
  it("ucl: the date for people who need a visa", () => {
    const UCL = [r("Applicants who need a visa", "2027-06-25"), r("Applicants who don't need a visa", "2027-08-27")];
    expect(dateFor(UCL, fall, { country: "United Kingdom" })).toBe("2027-06-25");
    expect(dateFor(UCL, { term: "fall-2027", citizenship: "British" }, { country: "United Kingdom" })).toBe("2027-08-27");
  });
  it("a scheme for home students in the notes doesn't close the round to everyone else", () => {
    expect(dateFor([r("March 2027 start", "2026-11-30", "CSPs apply to domestic applicants only."), r("July 2027 start (Winter intake)", "2027-05-31", "considered for a Commonwealth Supported Place, which applies to domestic applicants only.")], fall, { country: "Australia", region: "australia_nz" })).toBe("2027-05-31");
  });
  it("a general date after the last one for people from abroad isn't theirs", () => {
    expect(pick([r("international", "2026-11-15", "Applies to applicants needing a study permit."), r("general", "2027-01-15")], fall, { country: "Canada" }).state).toBe("closed");
    // but a passed priority round for them doesn't close the general one
    expect(dateFor([r("International fall, priority", "2026-12-01", "", null, "yes"), r("Fall, final", "2027-03-01")])).toBe("2027-03-01");
  });
});

describe("dates that aren't the application's", () => {
  it("skips opening days, deposits, papers, notices and events", () => {
    expect(
      dateFor([
        r("Applications open", "2027-01-05"),
        r("Early action merit notification", "2027-03-01", "", null, "yes"),
        r("Regular", "2027-01-20", "Regular applicants are not considered for merit scholarships.", null, "no"),
        r("supporting documents", "2027-01-10"),
        r("International tuition deposit", "2027-01-15"),
        r("Postgraduate Online Open Event", "2027-01-08", "Information event, not an application deadline."),
      ]),
    ).toBe("2027-01-20");
  });
  it("mcgill: the application, not the scholarship form a week later", () => {
    expect(dateFor([r("portal opens", "2026-10-01"), r("application deadline (international, non-Canadian/US high school)", "2027-01-15"), r("entrance scholarship application", "2027-01-21", "Separate application step.", null, "yes"), r("supporting documents", "2027-03-01")], fall, { country: "Canada" })).toBe("2027-01-15");
  });
  it("a scholarship round before the last date still comes first", () => {
    expect(pick([r("R1", "2027-01-05", "", null, "no"), r("R2", "2027-02-01", "", null, "yes"), r("R3", "2027-04-01", "", null, "no")])).toMatchObject({ date: "2027-02-01", funding: true });
  });
  it("only a scholarship round passed: the final date isn't known, which isn't closed", () => {
    expect(pick([r("HKPFS RGC initial application", "2026-12-01", "", null, "yes"), r("Non-HKPFS application", "", "Date not found")]).state).toBe("unknown");
  });
  it("a binding early round is used only when it's the only one", () => {
    expect(dateFor([r("Early Decision II", "2027-01-05"), r("Regular Decision", "2027-01-15")])).toBe("2027-01-15");
    expect(dateFor([r("Early Decision II", "2027-01-05")])).toBe("2027-01-05");
  });
  it("a window's name can hold its opening day", () => {
    expect(dateFor([r("Non-EU/non-EEA (applicant's category), window opens 2026-11-01", "2027-01-31")], fall, { country: "Germany" })).toBe("2027-01-31");
    expect(dateFor([r("Winter semester", "2027-04-01 to 2027-05-31")], fall, { country: "Germany" })).toBe("2027-05-31");
  });
});

describe("the start they want", () => {
  it("florida international: the fall intake of their programme", () => {
    expect(dateFor([r("MSF Fall (August) intake", "2027-07-01", "Page says 'July 1' with no year", null, "yes"), r("MSF Spring intake", "2026-12-01", "", null, "yes"), r("MBA in Business Analytics (spring start only)", "2026-12-15")], fall, undefined, "2026-11-20")).toBe("2027-07-01");
  });
  it("australia: semester 2 for someone starting in the northern autumn", () => {
    expect(dateFor([r("Semester 1 2027 (Feb)", "2026-12-15"), r("Semester 2 2027 (Jul)", "2027-05-15")], fall, { country: "Australia", region: "australia_nz" }, "2026-12-01")).toBe("2027-05-15");
  });
  it("europe's winter semester starts in the autumn, canada's winter in january", () => {
    expect(dateFor([r("WS", "2027-05-15", "", "WS 2027/28 (winter semester, starts September 2027)")], fall, { country: "Germany" })).toBe("2027-05-15");
    expect(pick([r("September (Fall) intake, domestic and international", "2026-12-15", "", "Fall 2027 (September)"), r("January (Winter) intake, international", "2027-08-01", "", "Winter 2028 (January)")], fall, { country: "Canada" })).toMatchObject({ state: "closed", date: "2026-12-15", later: { date: "2027-08-01", start: "January 2028" } });
  });
  it("rounds called winter and spring aren't starts unless there's a fall beside them", () => {
    expect(dateFor([r("Early (Fall 2027 round)", "2026-10-29"), r("Winter", "2027-01-26"), r("Spring", "2027-04-12")], fall, { country: "Italy" })).toBe("2027-01-26");
  });
  it("says next year's dates aren't out, instead of giving this year's", () => {
    expect(pick([r("Autumn 2027 entry", "2027-01-15", "", "Autumn 2027")], { term: "fall-2028", citizenship: "Nigeria" })).toEqual({ state: "not_out", like: { date: "2027-01-15", round: "Autumn 2027 entry" } });
  });
  it("a programme with one start only is dated for that start", () => {
    expect(pick([r("Final deadline, international applicants", "2027-01-15", "", "Summer 2027")], fall, { country: "Canada" })).toMatchObject({ state: "open", date: "2027-01-15", otherStart: true, start: "June 2027" });
  });
});

describe("when nothing is certain", () => {
  it("takes the earlier date when two disagree, and says it isn't sure", () => {
    expect(pick([r("Fall 2027 (third-party deadline)", "2027-01-03"), r("Fall 2027", "2027-01-15", "Not officially confirmed.")])).toMatchObject({ state: "open", sure: false });
    expect(pick([r("Round 2", "2027-01-15", "Missing materials page not confirmed", null, "yes"), r("Round 3", "2027-04-15")])).toMatchObject({ date: "2027-01-15", sure: false });
  });
  it("rolling, unknown and empty", () => {
    expect(pick([r("rolling admission", "", "Apply early.")])).toEqual({ state: "rolling" });
    expect(pick([])).toEqual({ state: "unknown" });
    expect(pick([r("FAFSA priority filing", "2027-03-02")])).toEqual({ state: "unknown" });
    expect(pickDeadline(null, TODAY)).toEqual({ state: "unknown" });
  });
});

describe("home and abroad", () => {
  it("knows a passport from the school's country", () => {
    expect(fromAbroad({ citizenship: "Ethiopian" }, { country: "Ethiopia" })).toBe(false);
    expect(fromAbroad({ citizenship: "United Kingdom" }, { country: "United States" })).toBe(true);
    expect(fromAbroad({ citizenship: "Nigeria", otherCitizenship: "Irish" }, { country: "Germany" })).toBe(false);
    expect(fromAbroad({}, { country: "Canada" })).toBe(true); // unknown: assume they'd need a visa
  });
  it("lists every date they could use, for the public pages", () => {
    expect(usableDates([r("R1", "2026-11-01"), r("R2", "2027-01-15"), r("Domestic", "2027-03-01"), r("Deposit", "2027-04-01")], TODAY)).toEqual(["2026-11-01", "2027-01-15"]);
  });
});

describe("the date on an application, chosen again every night", () => {
  const open = pick([r("R1", "2026-12-01"), r("R2", "2027-03-15")]);
  const closed = pick([r("Final", "2026-12-15", "", "Fall 2027"), r("Final", "2027-08-01", "", "Winter 2028 (January)")], fall, { country: "Canada" });
  const o = { hasDates: true };
  it("moves to the next round once one passes, and corrects a wrong one", () => {
    expect(redate("2026-12-01", open, TODAY, o)).toEqual({ date: "2027-03-15", why: "next_round" });
    expect(redate("2027-04-30", open, TODAY, o)).toEqual({ date: "2027-03-15", why: "corrected" });
    expect(redate(null, open, TODAY, o)).toEqual({ date: "2027-03-15", why: "found" });
    expect(redate("2027-03-15", open, TODAY, o)).toBeNull();
  });
  it("shows a closed round as closed, unless they chose the next start", () => {
    expect(redate("2027-01-30", closed, TODAY, o)).toEqual({ date: "2026-12-15", why: "closed" });
    expect(redate("2027-08-01", closed, TODAY, o)).toBeNull();
  });
  it("keeps the applicant's own date until it passes", () => {
    expect(redate("2027-01-10", closed, TODAY, { hasDates: true, byHand: "2027-01-10" })).toBeNull();
    expect(redate("2026-12-20", closed, TODAY, { hasDates: true, byHand: "2026-12-20" })).toEqual({ date: "2026-12-15", why: "closed" });
  });
  it("drops a date the school's rounds don't support, and keeps one when there are no rounds to check against", () => {
    expect(redate("2027-03-02", { state: "unknown" }, TODAY, o)).toEqual({ date: null, why: "removed" });
    expect(redate("2027-01-13", { state: "unknown" }, TODAY, { hasDates: false })).toBeNull();
  });
  it("says it in a sentence", () => {
    expect(closed.state === "closed" && closedLine("McGill", closed)).toBe("McGill's deadline for your start passed on 15 December 2026. Its next start, January 2028, takes applications until 1 August 2027.");
  });
  it("reminds at 14, 7, 3 and 1 days", () => {
    expect([15, 14, 8, 7, 4, 3, 1, 0, -1].map(signedBucket)).toEqual([null, "14", "14", "7", "7", "3", "1", "1", null]);
  });
});

// the first night's run moved 435 dates (22 dec 2026), and these it got wrong
describe("what the first nightly run got wrong", () => {
  it("an award's form after the application isn't the deadline", () => {
    expect(dateFor([r("Early Application Program deadline (includes BScN Collaborative)", "2027-01-29"), r("Global Leadership Award application deadline", "2027-02-11"), r("Document deadline for Early Application Programs", "2027-02-08")], fall, { country: "Canada" })).toBe("2027-01-29");
    expect(dateFor([r("Regular", "2027-01-31"), r("Entrance scholarship application deadline (priority round)", "2027-02-15", "", null, "yes"), r("Final", "2027-03-01")], fall, { country: "Canada" })).toBe("2027-01-31");
  });
  it("two unconfirmed dates: the earlier one", () => {
    expect(dateFor([r("Fall 2027 (third-party deadline)", "2027-01-03", "Another source gives January 15."), r("Fall 2027 (alternate primary deadline per another source)", "2027-01-15", "Not officially confirmed.")])).toBe("2027-01-03");
    expect(dateFor([r("Mastersportal listing", "2027-01-21"), r("educations.com listing", "2027-03-30")])).toBe("2027-01-21");
  });
  it("finishing prerequisites and confirming enrolment aren't applications", () => {
    expect(pick([r("Main application deadline", "2026-12-15"), r("Prerequisites completed by", "2027-07-15")])).toMatchObject({ state: "closed", date: "2026-12-15" });
    expect(pick([r("1º Semestre 2027 application window", "2026-10-31"), r("1º Semestre 2027 interest-in-enrollment confirmation", "2027-01-23"), r("1º Semestre 2027 enrollment", "2027-02-03")]).state).toBe("closed");
  });
  it("an early-bird window that passed, with nothing later on file, isn't closed", () => {
    expect(pick([r("early-bird", "2026-12-01", "", "2027/28"), r("English certificate deadline", "2027-03-04", "", "2027/28")], { term: "spring-2028", citizenship: "Ethiopia" }).state).toBe("unknown");
  });
  it("closing dates printed by country are only for those countries", () => {
    const deakin = [r("Trimester 1 2027 - Africa", "2026-12-04"), r("Trimester 1 2027 - Middle East and Latin America", "2027-01-08"), r("Trimester 1 2027 - Thailand and Laos", "2027-01-15")];
    const au = { country: "Australia", region: "australia_nz" };
    expect(dateFor(deakin, { term: "Spring 2027", citizenship: "Egyptian" }, au)).toBe("2027-01-08");
    expect(pick(deakin, { term: "Spring 2027", citizenship: "Nigerian" }, au)).toMatchObject({ state: "closed", date: "2026-12-04" });
  });
  it("a round marked not for them", () => {
    expect(pick([r("Window 1 (international Bachelor's)", "2026-11-30"), r("Swiss-bachelor round (not applicable to her)", "2027-04-30")], fall, { country: "Switzerland" })).toMatchObject({ state: "closed", date: "2026-11-30" });
  });
  it("austria isn't australia, and niger isn't nigeria", () => {
    expect(fromAbroad({ citizenship: "Australia" }, { country: "Austria" })).toBe(true);
    expect(fromAbroad({ citizenship: "Nigerien" }, { country: "Nigeria" })).toBe(true);
    expect(fromAbroad({ citizenship: "Nigerian" }, { country: "Nigeria" })).toBe(false);
    expect(fromAbroad({ citizenship: "Austrian" }, { country: "Austria" })).toBe(false);
    expect(fromAbroad({ citizenship: "Sudanese" }, { country: "Sudan" })).toBe(false);
  });
  it("the night never moves a date later on weak evidence", () => {
    const open = (o: object) => ({ state: "open", date: "2027-03-01", round: "x", funding: false, award: false, sure: true, start: null, otherStart: false, ...o }) as Parameters<typeof redate>[1];
    expect(redate("2027-02-01", open({ sure: false }), TODAY, { hasDates: true })).toBeNull();
    expect(redate("2027-02-01", open({ award: true }), TODAY, { hasDates: true })).toBeNull();
    expect(redate("2026-12-01", open({ award: true }), TODAY, { hasDates: true })).toBeNull();
    expect(redate("2026-12-01", open({ sure: false }), TODAY, { hasDates: true })).toMatchObject({ date: "2027-03-01", why: "next_round" });
    expect(redate("2027-04-01", open({ sure: false }), TODAY, { hasDates: true })).toMatchObject({ date: "2027-03-01", why: "corrected" });
  });
});
