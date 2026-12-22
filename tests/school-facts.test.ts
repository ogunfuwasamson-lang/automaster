import { describe, expect, it } from "vitest";
import { factsFaq, factsSentence, majorCount, schoolFacts, type SchoolFacts } from "@/lib/school-facts";
import { schoolCopy } from "@/lib/directory-copy";
import type { DirSchool } from "@/lib/directory";

const full: SchoolFacts = {
  admissions: { rate: 0.127, applied: 9988, satRW: [680, 750], toefl: "required" },
  cost: { tuition: 64862, roomBoard: 15878, books: 800, total: 83490 },
  students: { undergrads: 1775, international: 0.185, perTeacher: 9 },
  majors: { bachelor: ["Anthropology, General", "Chemistry, General"] },
};

const school: DirSchool = {
  id: "x", slug: "grinnell-college", country: "US", region: "IA", regionSlug: "ia", name: "Grinnell College", aliases: [], city: "Grinnell",
  kind: null, control: "private_nonprofit", highest: "Bachelor's degree", recognition: null, registry: "ipeds", registryId: "153384",
  website: "https://www.grinnell.edu/", admissions: "https://www.grinnell.edu/admission", apply: null, international: null, aid: null, netPrice: null,
  checked: "2026-12-19", nameLocal: null, issues: [],
};

describe("school facts", () => {
  it("only looks up US schools from IPEDS", () => {
    expect(schoolFacts({ country: "GB", registry: "ofs", registryId: "153384" })).toBeNull();
    expect(schoolFacts({ country: "US", registry: "ipeds", registryId: "000000" })).toBeNull();
  });

  it("has figures for the sample school", () => {
    const f = schoolFacts(school);
    expect(f?.admissions?.rate).toBeGreaterThan(0);
    expect(f?.majors?.bachelor?.length).toBeGreaterThan(10);
  });

  it("writes a sentence from the figures it has, and none from nothing", () => {
    expect(factsSentence("Grinnell College", full)).toBe(
      "Grinnell College admitted 13% of first-year applicants in fall 2023. It has 1,775 undergraduates, 19% of them from outside the US, and costs about $83,490 a year including housing (2023-24).",
    );
    expect(factsSentence("X", {})).toBeNull();
    expect(factsSentence("X", { admissions: { open: true } })).toBe("X has open admission.");
    expect(factsSentence("X", { cost: { tuition: 9000 } })).toBe("X charges $9,000 a year in tuition and fees (2023-24).");
  });

  it("asks only the questions the figures answer", () => {
    const q = factsFaq("Grinnell College", full).map(([q]) => q);
    expect(q).toEqual(["What is the acceptance rate at Grinnell College?", "Does Grinnell College require the TOEFL?", "How much does Grinnell College cost per year?", "What majors does Grinnell College offer?"]);
    expect(factsFaq("X", { students: { undergrads: 100 } })).toEqual([]);
    expect(majorCount(full)).toBe(2);
  });
});

describe("US copy for undergraduate-only schools", () => {
  it("doesn't talk about graduate programs the school doesn't have", () => {
    const c = schoolCopy(school, "Grinnell, Iowa, United States");
    expect(c.apply.join(" ")).not.toMatch(/Graduate programmes at/);
    expect(c.how).not.toMatch(/Graduate programmes/);
    expect(c.needs.join(" ")).not.toMatch(/statement of purpose/i);
    expect(schoolCopy({ ...school, highest: "Doctor's degree" }, "x").apply[0]).toMatch(/Graduate programmes at/);
  });
});
