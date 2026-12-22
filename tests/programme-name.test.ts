import { describe, expect, it } from "vitest";
import { isName, isSchoolName, namesFor, tidyName } from "@/lib/programme-name";

describe("programme and school names", () => {
  it("turns away what isn't a name", () => {
    for (const s of ["", "  ", "unknown", "Unknown department", "Not specified (EPFL Master's, 29 programmes)", "MSc", "master's degree", "TBD", "n/a", null, undefined]) expect(isName(s), String(s)).toBe(false);
    for (const s of ["", "unknown", "Not stated in notes", "UM", null]) expect(isSchoolName(s), String(s)).toBe(false);
  });
  it("keeps short names that are real", () => {
    for (const s of ["MBA", "LLB", "LLM", "MSN", "Law", "Computer Science", "MSc Finance", "Nanoscience (MSc)", "No-Code Product Design"]) expect(isName(s), s).toBe(true);
    for (const s of ["MIT", "UCL", "KU Leuven", "The Not-for-Profit College"]) expect(isSchoolName(s), s).toBe(true);
  });
  it("drops the researcher's remarks", () => {
    expect(tidyName("Computer Science (BA), page not verified; Swarthmore admits to the college, not to a specific major")).toBe("Computer Science (BA)");
    expect(tidyName("Economics (major not verified)")).toBe("Economics");
    expect(tidyName("Business Administration, Management and Economics")).toBe("Business Administration, Management and Economics");
    expect(tidyName("Applied Economics (Advanced Academic Programs)")).toBe("Applied Economics (Advanced Academic Programs)");
  });
  it("falls back to what was asked for", () => {
    expect(namesFor({ school: "University of Oxford", program: "MSc" }, { program: "MSc Global Governance and Diplomacy" })).toEqual({ school: "University of Oxford", program: "MSc Global Governance and Diplomacy" });
    expect(namesFor({ school: "", program: "BSc in Computer Science" }, { school: "University of Pannonia" })).toEqual({ school: "University of Pannonia", program: "BSc in Computer Science" });
    expect(namesFor({ school: "unknown", program: "" }, {})).toBeNull();
  });
});
