import { describe, expect, it } from "vitest";
import { datesIn, linesOf, pageFacts, prints } from "@/lib/page-facts";

// the sentences schools really use, on made-up pages. a page that says two different things must say nothing
const page = (...lines: string[]) => `<html><head><script>var IELTS = 9</script></head><body><nav><a>Apply by 1 May 2020</a></nav>${lines.map((l) => `<p>${l}</p>`).join("")}</body></html>`;
const facts = (...lines: string[]) => pageFacts(page(...lines));
const ielts = (...l: string[]) => facts(...l).ielts?.v ?? null;
const toefl = (...l: string[]) => facts(...l).toefl?.v ?? null;
const test = (...l: string[]) => facts(...l).test?.v ?? null;
const letter = (...l: string[]) => facts(...l).letter?.v ?? null;
const grade = (...l: string[]) => facts(...l).grade?.v ?? null;

describe("lines", () => {
  it("are what a reader sees: cells and items apart, menus and scripts gone", () => {
    expect(linesOf("<nav>Menu item</nav><table><tr><td>Round&nbsp;1</td><td>15 January 2027</td></tr></table><ul><li>IELTS &ge; 6.5</li></ul><script>x()</script>")).toEqual(["Round 1", "15 January 2027", "IELTS ≥ 6.5"]);
  });
});

describe("English scores", () => {
  it("is the overall score, not the one for each part", () => {
    expect(ielts("IELTS Academic: 7.0 overall with no less than 6.5 in each component.")).toBe(7);
    expect(ielts("IELTS: a minimum overall score of 6.5, with 6.0 in each band")).toBe(6.5);
    expect(ielts("You need an overall score of 6.5 in IELTS.")).toBe(6.5);
    expect(ielts("TOEFL iBT 90 or IELTS 6,5")).toBe(6.5);
    expect(toefl("TOEFL iBT: at least 90 overall, with 20 in each section")).toBe(90);
    expect(toefl("TOEFL iBT 4.5 (or 100 on the older scale)")).toBe(100);
    expect(toefl("IELTS 7.0 or TOEFL iBT 100 or Duolingo 120")).toBe(100);
  });
  it("is nothing when the page gives several, or none", () => {
    expect(ielts("Band A: IELTS 6.5", "Band B: IELTS 7.0", "Band C: IELTS 7.5")).toBeNull();
    expect(ielts("IELTS results must be less than 2 years old.")).toBeNull();
    expect(ielts("We accept IELTS, TOEFL and Duolingo.")).toBeNull();
    expect(toefl("Our TOEFL code is 2965.")).toBeNull();
    expect(toefl("TOEFL scores from 2026 use the new scale.")).toBeNull();
  });
});

describe("the GRE or GMAT", () => {
  it("is needed, not needed, a choice, or can be waived", () => {
    expect(test("A GMAT or GRE score is required for all applicants.")).toBe("required");
    expect(test("GRE scores are not required for this programme.")).toBe("not_required");
    expect(test("We no longer require the GRE.")).toBe("not_required");
    expect(test("No GMAT needed.")).toBe("not_required");
    expect(test("GRE scores are optional for Fall 2027.")).toBe("optional");
    expect(test("Submitting a GMAT score is not mandatory but may strengthen your application.")).toBe("optional");
    expect(test("A GMAT or GRE score is required.", "Applicants with five years of work experience can request a GMAT waiver.")).toBe("waivable");
  });
  it("is nothing when the page says both", () => {
    expect(test("The GRE is required for the PhD.", "The GRE is not required for the master's.")).toBeNull();
    expect(test("The Graduate School is great.")).toBeNull();
  });
  it("is the SAT or ACT for a bachelor's", () => {
    expect(pageFacts(page("We are test-optional: you choose whether to send SAT or ACT scores."), true).test?.v).toBe("optional");
    expect(pageFacts(page("You must act before the deadline."), true).test).toBeNull();
  });
});

describe("a letter that they were taught in English", () => {
  it("works, doesn't, or depends", () => {
    expect(letter("We accept a Medium of Instruction letter from your university as proof of English.")).toBe("accepted");
    expect(letter("We do not accept Medium of Instruction letters as evidence of English language ability.")).toBe("not_accepted");
    expect(letter("You may be exempt from the English test if your bachelor's degree was taught entirely in English.")).toBe("case_by_case");
    expect(letter("Applicants who completed a degree taught in English in the UK, Ireland or Australia do not need a test.")).toBe("case_by_case");
  });
  it("isn't the language of the course itself", () => {
    expect(letter("The programme is taught entirely in English, so you need IELTS 6.5.")).toBeNull();
  });
});

describe("grades", () => {
  it("is the lowest class they take", () => {
    expect(grade("A 2:1 honours degree or equivalent in a related subject.")).toEqual({ cls: "upper" });
    expect(grade("You need a first or upper second-class honours degree.")).toEqual({ cls: "upper" });
    expect(grade("Minimum second class honours, lower division (2:2), or its international equivalent")).toEqual({ cls: "lower" });
  });
  it("or the GPA", () => {
    expect(grade("A minimum GPA of 3.0 on a 4.0 scale is required.")).toEqual({ four: 3 });
    expect(grade("Applicants must have at least a 3.25 cumulative GPA.")).toEqual({ four: 3.25 });
    expect(grade("A minimum B average in the last two years of study.")).toEqual({ four: 3 });
    expect(grade("Students must have a B+ average or better.")).toEqual({ four: 3.3 });
  });
  it("isn't the class profile, a second chance or a scholarship", () => {
    expect(grade("The average GPA of admitted students is 3.7.")).toBeNull();
    expect(grade("Applicants with a 2:2 degree may be considered with relevant work experience.")).toBeNull();
    expect(grade("A 2:1 honours degree.", "Applicants with a 2:2 degree may be considered with relevant work experience.")).toEqual({ cls: "upper" });
    expect(grade("Scholarship: a minimum GPA of 3.8 is required.")).toBeNull();
    expect(grade("The programme lasts 2.5 years and requires 120 credits.")).toBeNull();
  });
});

describe("closing dates", () => {
  const days = (...l: string[]) => facts(...l).dates.map((d) => `${d.y ?? "?"}-${d.md}`);
  it("are read in the ways schools print them", () => {
    expect(days("Application deadline: 15 January 2027")).toEqual(["2027-01-15"]);
    expect(days("Applications close on January 4, 2027 at 11:59 pm.")).toEqual(["2027-01-04"]);
    expect(days("Apply by 1st February.")).toEqual(["?-02-01"]);
    expect(days("Deadline 31.05.2027")).toEqual(["2027-05-31"]);
    expect(days("Deadline 31/05/2027")).toEqual(["2027-05-31"]);
    expect(days("Deadline 05/04/2027")).toEqual([]); // may or april, nobody can say
    expect(days("The application period is from 1 October 2026 until 15 January 2027.").sort()).toEqual(["2026-10-01", "2027-01-15"]);
  });
  it("and under a heading that says what they are", () => {
    expect(pageFacts("<table><tr><th>Application deadline</th></tr><tr><td>10 March 2027</td></tr></table>").dates).toEqual([{ md: "03-10", y: "2027", said: "Application deadline: 10 March 2027" }]);
  });
  it("aren't any other day, nor one in the menu", () => {
    expect(days("The semester starts on 1 September 2027.", "Posted 3 March 2026")).toEqual([]);
  });
  it("say whether the day we hold is printed", () => {
    const d = datesIn("15 January 2027");
    expect(prints(d, "2027-01-15")).toBe(true);
    expect(prints(d, "2026-01-15")).toBe(false);
    expect(prints(datesIn("15 January"), "2027-01-15")).toBe(true);
    expect(prints(d, "2027-01-04")).toBe(false);
  });
});
