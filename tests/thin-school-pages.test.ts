import { describe, expect, it } from "vitest";
import { thinUsSchool, worthIndexing, type DirSchool } from "@/lib/directory";

const base: DirSchool = {
  id: "x", slug: "x", country: "US", region: "OH", regionSlug: "ohio", name: "Example College", aliases: [], city: null, kind: null,
  control: null, highest: "Bachelor's degree", recognition: null, registry: "ipeds", website: "https://example.edu",
  admissions: "https://example.edu/admissions", apply: null, international: null, aid: null, netPrice: null, checked: "2026-12-19",
  nameLocal: null, issues: [],
};

describe("thin US school pages", () => {
  it("asks search engines not to list US schools whose highest award is a bachelor's or postbacc certificate", () => {
    expect(worthIndexing(base)).toBe(false);
    expect(worthIndexing({ ...base, highest: "Postbaccalaureate certificate" })).toBe(false);
    expect(thinUsSchool(base)).toBe(true);
  });

  it("keeps graduate schools indexed", () => {
    for (const highest of ["Master's degree", "Doctor's degree", "Post-master's certificate"]) expect(worthIndexing({ ...base, highest })).toBe(true);
  });

  it("keeps schools we've written a full guide for, whatever their highest award", () => {
    expect(worthIndexing({ ...base, name: "Harvard University" })).toBe(true);
  });

  it("still needs official admissions links, and leaves other countries alone", () => {
    expect(worthIndexing({ ...base, highest: "Doctor's degree", admissions: null })).toBe(false);
    expect(worthIndexing({ ...base, country: "FR" })).toBe(true);
    expect(thinUsSchool({ ...base, country: "CA" })).toBe(false);
  });
});
