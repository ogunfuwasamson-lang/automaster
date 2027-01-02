import { describe, expect, it } from "vitest";
import { against, gradeOf, readGrade, ruleName, type GradeRule } from "@/lib/grades";

// how people write their grades (the shapes seen in profiles, with made-up numbers), read as one of four classes
const cls = (grade: string, country = "", degree = "BSc") => readGrade({ grade, country, degree })?.cls ?? null;

describe("reading a grade", () => {
  it("reads a number on its school's scale", () => {
    expect(cls("CGPA 3.62/4.00")).toBe("first");
    expect(cls("CGPA: 3.10 / 4.00")).toBe("upper");
    expect(cls("2.71 out of 4.00")).toBe("lower");
    expect(cls("CGPA of 2.1")).toBe("third");
    expect(cls("4.21/5.00", "Nigeria")).toBe("upper");
    expect(cls("CGPA 4.6")).toBe("first"); // above 4, so it's out of 5
    expect(cls("CGPA 8.4/10", "India")).toBe("first");
    expect(cls("13.2/20", "France")).toBe("upper");
  });
  it("knows what the same number means somewhere else", () => {
    expect(cls("CGPA 3.40", "Ethiopia")).toBe("upper");
    expect(cls("CGPA 3.40", "Nigeria")).toBe("lower"); // universities there mark out of 5
    expect(cls("CGPA 3.40", "Nigeria", "HND")).toBe("upper"); // polytechnics out of 4
    expect(cls("72%", "Kenya")).toBe("first");
    expect(cls("72%", "China")).toBe("lower");
    expect(readGrade({ gpa: 1.4, gpa_scale: 5, country: "Germany" })?.cls).toBe("first"); // 1 is the best there
  });
  it("reads a class by its name", () => {
    expect(cls("First Class Honours")).toBe("first");
    expect(cls("Second Class Upper (2:1)")).toBe("upper");
    expect(cls("Second Class Honours (Upper Division)")).toBe("upper");
    expect(cls("Second class lower division")).toBe("lower");
    expect(cls("Very Great Distinction")).toBe("first");
    expect(cls("Distinction")).toBe("upper");
    expect(cls("Lower credit", "Nigeria", "HND")).toBe("lower");
    expect(cls("Third class")).toBe("third");
    expect(cls("a 2.1 honours degree")).toBe("upper");
    expect(cls("CGPA 2.2")).toBe("third"); // a mark out of 4, not a 2:2
  });
  it("doesn't take an exam for the degree", () => {
    expect(readGrade({ grade: "CGPA 3.55, exit exam 61%", country: "Ethiopia" })?.said).toBe("3.55 out of 4");
    expect(readGrade({ grade: "National exit examination 74%", country: "Ethiopia" })).toBeNull();
    expect(readGrade({ grade: "Major GPA 3.9, CGPA 3.2", country: "Ethiopia" })?.cls).toBe("upper");
  });
  it("says nothing when there's nothing to read", () => {
    for (const grade of ["", "Pass", "Graduation approved", "In progress", "B grade; 612 total marks"]) expect(readGrade({ grade })).toBeNull();
  });
});

describe("the grade a programme is judged on", () => {
  const school = { degree: "Secondary school certificate", grade: "92%", end: "2019" };
  const bachelor = { degree: "B.Sc", grade: "CGPA 3.1/4.0", end: "2024" };
  it("is the bachelor's for a master's, and the latest results for a bachelor's", () => {
    expect(gradeOf({ education: [school, bachelor] }, "masters")?.said).toBe("3.1 out of 4");
    expect(gradeOf({ education: [school] }, "undergraduate")?.cls).toBe("first");
    expect(gradeOf({ education: [school] }, "masters")).toBeNull(); // school marks don't say how the degree went
  });
  it("is what they said in setup, when their papers say nothing", () => {
    expect(gradeOf({ education: [], confirmed_facts: [{ topic: "degree result", value: "Second class upper (2:1), or GPA 3.0 to 3.49" }] }, "masters")).toMatchObject({ cls: "upper", said: "a second class upper (2:1)" });
  });
});

describe("against a school's rule", () => {
  const how = (grade: string, rule: GradeRule, country = "Ethiopia") => against(readGrade({ grade, country })!, rule);
  it("is clear when it's clear", () => {
    expect(how("3.6/4.0", { cls: "upper" })).toBe("met");
    expect(how("3.6/4.0", { four: 3 })).toBe("met");
    expect(how("2.4/4.0", { cls: "upper" })).toBe("short");
    expect(how("4.1/5.0", { four: 3 }, "Nigeria")).toBe("met");
    expect(how("72%", { pct: 60 }, "India")).toBe("met");
  });
  it("and says so when a school may read it either way", () => {
    expect(how("3.05/4.0", { cls: "upper" })).toBe("near");
    expect(how("2.9/4.0", { four: 3 })).toBe("near");
    expect(how("3.3/5.0", { cls: "upper" }, "Nigeria")).toBe("near");
    expect(how("57%", { pct: 60 }, "India")).toBe("near");
  });
  it("names the rule in plain words", () => {
    expect(ruleName({ cls: "upper" })).toBe("a second class upper (2:1)");
    expect(ruleName({ four: 3 })).toBe("a GPA of 3.0");
    expect(ruleName({ four: 3.25 })).toBe("a GPA of 3.25");
  });
});
