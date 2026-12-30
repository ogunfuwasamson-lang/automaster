import { describe, expect, it } from "vitest";
import { offline } from "@/lib/offline";

describe("offline", () => {
  const today = "2026-12-30";
  it("knows the DAAD's sites, on any address under them", () => {
    expect(offline("https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/9111/", today)).toBe(true);
    expect(offline("https://www.daad.de/en/", today)).toBe(true);
    expect(offline("https://www.study-in-germany.de/en/", today)).toBe(true);
  });
  it("leaves every other site alone, whatever its name holds", () => {
    expect(offline("https://www.uni-potsdam.de/en/studium", today)).toBe(false);
    expect(offline("https://notdaad.de/", today)).toBe(false);
    expect(offline("https://example.org/?next=https://www.daad.de/", today)).toBe(false);
    expect(offline("https://www.daad.org.uk/", today)).toBe(false);
    expect(offline(null, today)).toBe(false);
    expect(offline("not an address", today)).toBe(false);
  });
  it("stops by itself, so nobody is kept from a site that's back", () => {
    expect(offline("https://www.daad.de/en/", "2026-12-16")).toBe(false);
    expect(offline("https://www.daad.de/en/", "2027-01-15")).toBe(true);
    expect(offline("https://www.daad.de/en/", "2027-01-16")).toBe(false);
  });
});
