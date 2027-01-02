import { describe, expect, it } from "vitest";
import { asStored, forEveryone, ownWords, schoolOnly, schoolRound } from "@/lib/school-notes";
import { emptyProfile } from "@/lib/profile";

// made-up people and schools
describe("what's kept on a programme is what the school says", () => {
  it("leaves out a sentence about one applicant, and keeps the rest", () => {
    expect(schoolOnly("IELTS 6.5 overall, 6.0 in each part. The applicant's degree from Made-up College does not qualify for a waiver.")).toBe("IELTS 6.5 overall, 6.0 in each part.");
    expect(schoolOnly("Waivers for McNair Scholars and veterans only; the applicant fits none, so budget the full $50.")).toBe("Waivers for McNair Scholars and veterans only.");
    expect(schoolOnly("Applicant lives in Freedonia, so no fee waiver applies.")).toBeNull();
    expect(schoolOnly("Fees are about GBP 33,600 a year. That is far above the applicant's budget. Three awards are open to everyone.")).toBe("Fees are about GBP 33,600 a year. Three awards are open to everyone.");
  });
  it("keeps the school's own rules, however they name an applicant", () => {
    for (const s of ["Required if the applicant's university is outside Canada.", "Each applicant must send two letters.", "An applicant who holds a degree taught in English needs no test.", "Applicants from listed countries pay nothing.", "Results are shown on the applicant portal."]) expect(schoolOnly(s)).toBe(s);
  });
  it("drops a bracket about one person, and keeps the rule around it", () => {
    expect(schoolOnly("Others (including this applicant) can request a departmental waiver.")).toBe("Others can request a departmental waiver.");
    expect(schoolOnly("IELTS 6.5 (6.0 in each part).")).toBe("IELTS 6.5 (6.0 in each part).");
  });
  it("doesn't stop a sentence at a short form", () => {
    expect(schoolOnly("The fee is approx. USD 40 for everyone. This applicant can pay it.")).toBe("The fee is approx. USD 40 for everyone.");
    expect(schoolOnly("Open to U.S. Citizens and others.")).toBe("Open to U.S. Citizens and others.");
  });
  it("leaves out a person's name, school and employer, unless the university has the same word in its own name", () => {
    const p = emptyProfile();
    p.identity.full_name = "Tobi Lakemoor Ade";
    p.education = [{ institution: "Made-up College of Technology (MUCTECH)" } as (typeof p.education)[number]];
    p.work = [{ company: "Example Foods" } as (typeof p.work)[number]];
    const own = ownWords(p, ["University of Lakemoor", "MSc Finance", "Freedonia"]);
    expect(own).toEqual(["tobi", "made up college of technology", "muctech", "example foods"]);
    expect(schoolOnly("Veterans pay nothing. Tobi does not appear to qualify.", own)).toBe("Veterans pay nothing.");
    expect(schoolOnly("MUCTECH letters: not found. Ask Lakemoor's admissions office.", own)).toBe("Ask Lakemoor's admissions office.");
  });
  it("keeps a round's name, without the words about one person", () => {
    expect(schoolRound({ round: "Round 2 (the applicant's round)", notes: "For the applicant's start. Closes at noon." })).toEqual({ round: "Round 2", notes: "Closes at noon." });
    expect(schoolRound({ round: "Regular (international applicants)", notes: "" })).toEqual({ round: "Regular (international applicants)", notes: "" });
  });
  it("covers every note the research saves, and every one read back", () => {
    const one = "The applicant has no score.";
    const f = forEveryone({ test_notes: one, english_notes: `IELTS 6.5. ${one}`, fee_waiver_notes: one, funding_summary: `Two awards. ${one}`, post_study_work: one, portal_notes: one, deadlines: [{ round: "Round 1", notes: one }], funding: [{ notes: one }] });
    expect(JSON.stringify(f)).not.toContain("applicant");
    expect(f.english_notes).toBe("IELTS 6.5.");
    const row = asStored({ id: "x", fee_waiver: one, funding_signals: { summary: `No tuition fees. ${one}`, english_notes: one, full_funding_realistic: "rare", grade: { four: 3 } }, deadlines: [{ round: "Round 1", date: "2027-03-01", notes: one }] });
    expect(JSON.stringify(row)).not.toContain("applicant");
    expect(row.funding_signals).toEqual({ summary: "No tuition fees.", english_notes: "", full_funding_realistic: "rare", grade: { four: 3 } });
    expect(row.deadlines[0].date).toBe("2027-03-01");
  });
});
