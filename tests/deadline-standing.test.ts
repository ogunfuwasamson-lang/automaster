import { describe, expect, it } from "vitest";
import { standing, type Round } from "@/lib/deadline";

const day = "2027-01-15";
const row = (round: string, notes = "", date = day): Round => ({ round, date, notes });
const sure = (round: string, notes = "") => standing([row(round, notes)], day)?.sure;

// what the message with their best matches may say about a date: the notes are the research's own words
describe("how far a date on file can be trusted", () => {
  it("is sure of one the school's own page gives, even when the note mentions another site", () => {
    expect(sure("Regular Decision")).toBe(true);
    expect(sure("Non-EU application fee payment deadline", "Per official CBS page. Mastersportal lists the same date for the non-EU scholarship.")).toBe(true);
    expect(sure("regular", "Graduate School lists 01/14/2027 at 11:59:59 p.m. Eastern; aggregator lists January 15.")).toBe(true);
    expect(sure("application deadline", "Official programme page. Third-party (not official): window 2026-10-16 to 2027-01-15.")).toBe(true);
  });
  it("is sure of a day the page prints without its year", () => {
    expect(sure("Regular Decision", "Page gives month and day only; year assumed from fall-2027 cycle. Confirm with admissions office.")).toBe(true);
    expect(sure("First-year", "Year not shown on official page; assumed fall-2027 cycle.")).toBe(true);
  });
  it("isn't sure of one from another site, or that nobody has confirmed", () => {
    expect(sure("Fall 2027 MCS (unverified; third-party Collegedunia)", "Not found on an official page.")).toBe(false);
    expect(sure("Round 3 (unofficial)", "From one aggregator, unverified.")).toBe(false);
    expect(sure("Non-EU deadline", "Per aggregator listings for September 2027 entry. Official CBS page lists 15 January 2026; 2027 date not confirmed on an official page.")).toBe(false);
    expect(sure("Non-EU/EFTA deadline", "Per the official Aerospace page for 2027-28, not confirmed for ME. Several third-party sites give 2027-04-01.")).toBe(false);
    expect(sure("annual intake", "Inferred by applying the standing rule; not confirmed.")).toBe(false);
  });
  it("is sure when any one of the rows for that day is", () => {
    expect(standing([row("non-IB applicants", "Per two third-party sites. Not confirmed on an official page."), row("IB Diploma applicants", "Official IB page gives January 15 with no year.")], day)).toEqual({ sure: true, form: false });
  });
  it("tells a scholarship form's day from the application's", () => {
    expect(standing([row("Fall 2027 prestigious awards (AwardSpring)", "Not accepted after that date.")], day)?.form).toBe(true);
    expect(standing([row("Graduate Support Scheme (needs-based)", "Per official Master's in Management page.")], day)?.form).toBe(true);
    expect(standing([row("Scholarship application"), row("Application deadline")], day)?.form).toBe(false);
  });
  it("says nothing of a date no row has", () => {
    expect(standing([row("Application deadline")], "2027-02-01")).toBeNull();
    expect(standing(null, day)).toBeNull();
    expect(standing([row("Application deadline")], null)).toBeNull();
  });
  it("doesn't call a day theirs when the listing says others apply on another one", () => {
    const note = "Other deadlines apply for some applicants or semesters; check the course page.";
    expect(standing([row("Next application deadline (DAAD listing)", note)], day)).toEqual({ sure: false, form: false, some: true });
    expect(standing([row("Next application deadline (DAAD listing)")], day)).toEqual({ sure: true, form: false });
    // another row for the same day that stands on its own is enough
    expect(standing([row("Next application deadline (DAAD listing)", note), row("Non-EU applicants", "Per the official admissions page.")], day)?.sure).toBe(true);
  });
});
