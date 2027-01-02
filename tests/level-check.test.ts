import { describe, expect, it } from "vitest";
import { degreeHeld, levelDoubt } from "@/lib/level-check";
import { bestEmail, bestText, type Best } from "@/lib/best-rules";

const today = "2026-12-29";
const e = (degree: string | null, end: string | null, grade: string | null = null) => ({ degree, end, grade });

describe("which degree someone already holds", () => {
  it("counts a bachelor's or a master's once its end date has passed", () => {
    expect(degreeHeld([e("Bachelor of Science", "2025-06")], today)).toBe("bachelor's");
    expect(degreeHeld([e("B.Sc", "2021-07"), e("M.Sc", "2024-02")], today)).toBe("master's");
    expect(degreeHeld([e("Bachelor of Laws (LLB)", "2026-06")], today)).toBe("bachelor's");
    expect(degreeHeld([e("Master of Business Administration", "2020-02")], today)).toBe("master's");
    expect(degreeHeld([e("BA Degree", "2024")], today)).toBe("bachelor's");
  });
  it("never counts one that's still going, has no date, or isn't a degree", () => {
    expect(degreeHeld([e("Bachelor of Science", null)], today)).toBeNull();
    expect(degreeHeld([e("Bachelor of Science", "2027-06")], today)).toBeNull();
    expect(degreeHeld([e("Bachelor of Science", "2026-07", "In progress")], today)).toBeNull();
    expect(degreeHeld([e("Doctor of Medicine", null)], today)).toBeNull();
    expect(degreeHeld([e("West African Senior School Certificate", "2017"), e("Diploma", "2021-05"), e("Level IV certificate", "2025")], today)).toBeNull();
  });
  it("needs a result before it trusts this year's date with no month", () => {
    expect(degreeHeld([e("Bachelor of Arts", "2026")], today)).toBeNull();
    expect(degreeHeld([e("Bachelor of Arts", "2026", "CGPA 3.4")], today)).toBe("bachelor's");
  });
});

describe("a level that doesn't fit the degree", () => {
  const p = (study_level: "undergraduate" | "masters" | "phd" | null, education: ReturnType<typeof e>[]) => ({ education, goals: { study_level } }) as unknown as Parameters<typeof levelDoubt>[0];
  it("asks only someone who chose undergraduate and holds a degree", () => {
    expect(levelDoubt(p("undergraduate", [e("Bachelor of Arts", "2025-06")]), today)?.text).toContain("already hold a bachelor's degree. If you're looking for a master's");
    expect(levelDoubt(p("undergraduate", [e("Master of Arts", "2025-06")]), today)?.text).toContain("a PhD or another master's");
    expect(levelDoubt(p("masters", [e("Bachelor of Arts", "2025-06")]), today)).toBeNull();
    expect(levelDoubt(p("undergraduate", [e("Diploma", "2025-06")]), today)).toBeNull();
    expect(levelDoubt(p(null, [e("Bachelor of Arts", "2025-06")]), today)).toBeNull();
  });
  it("is said in the email, in both its forms, and nowhere when there's no doubt", () => {
    const b: Best = { first: "Ada", awards: [], setup: false, programmes: [{ id: "a1", name: "BSc Economics", school: "University of Leeds", country: "United Kingdom", deadline: "2027-01-29", band: "possible", funding: null }] };
    const doubt = levelDoubt(p("undergraduate", [e("Bachelor of Arts", "2025-06")]), today);
    const said = JSON.stringify(bestEmail({ ...b, doubt }, today, "https://tryivyward.com").blocks);
    expect(said).toContain("Is an undergraduate place what you want?");
    expect(bestText({ ...b, doubt }, today, "https://tryivyward.com", "https://x/stop")).toContain("change the level in your profile");
    expect(JSON.stringify(bestEmail(b, today, "https://tryivyward.com").blocks)).not.toContain("undergraduate place");
  });
});
