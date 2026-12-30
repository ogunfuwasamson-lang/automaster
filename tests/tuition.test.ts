import { describe, expect, it } from "vitest";
import { feeNumber, tuitionFree, tuitionOf, tuitionText } from "@/lib/tuition";

const row = (tuition_usd: number | null, duration_months: number | null, summary = "", tuition_basis?: string) => ({ tuition_usd, duration_months, funding_signals: { summary, tuition_basis } });

describe("what a stored fee is", () => {
  it("shares a whole-course fee over its years (Australia's register)", () => {
    const phd = row(96088, 48, "Tuition: AUD 144,929 for the whole course (about $96,088, converted at Bank of England rates of 26 Nov 2026).");
    expect(tuitionOf(phd)).toEqual({ usd: 96088, per: "programme", yearUsd: 24000 });
    expect(tuitionText(phd)).toBe("about $24,000 a year ($96,100 for the whole programme)");
  });
  it("knows a year's fee from a total", () => {
    expect(tuitionOf(row(47327, 48, "Tuition: GBP 36,100 a year for international students in 2027/28 (about $47,327, converted at…)"))?.yearUsd).toBe(47327);
    expect(tuitionOf(row(7077, 24, "International tuition: CAD 10,082 per year (about $7,077 a year, converted at…)"))?.per).toBe("year");
    expect(tuitionOf(row(37298, 24, "International tuition: EUR 17,000 per year (about $37,298 in total, converted at…)"))?.yearUsd).toBe(18600);
    expect(tuitionOf(row(39492, 24, "Tuition: EUR 9,000 per semester (DAAD listing). Taught in English."))?.yearUsd).toBe(19700);
  });
  it("a one-year programme's fee is a year's", () => {
    expect(tuitionText(row(85871, 12, "Tuition: GBP 65,500 (about $85,871…)"))).toBe("about $85,900 for the whole programme");
    expect(tuitionOf(row(85871, 12))?.yearUsd).toBe(85871);
  });
  it("claims nothing when the page's words don't say", () => {
    const t = row(33091, 48, "No full-funding information found.");
    expect(tuitionOf(t)).toEqual({ usd: 33091, per: "unknown", yearUsd: null });
    expect(tuitionText(t)).toMatch(/check whether that's a year or the whole programme/);
  });
  it("takes what the reader said it was", () => {
    expect(tuitionOf(row(40000, 24, "", "a_year"))?.yearUsd).toBe(40000);
    expect(tuitionOf(row(40000, 24, "", "whole_programme"))?.yearUsd).toBe(20000);
    expect(tuitionOf(row(40000, null, "", "whole_programme"))?.yearUsd).toBeNull();
  });
  it("says when there's none to pay", () => {
    const potsdam = row(null, 24, "No tuition fees (a semester contribution for services still applies). Taught in English. Length: 4 semesters.");
    expect(tuitionFree(potsdam)).toBe(true);
    expect(tuitionText(potsdam)).toBe("none to pay, only a contribution each semester");
    expect(tuitionFree(row(null, 24, "Tuition varies by applicant (for example, fees for non-EU students in some states); see the course page."))).toBe(false);
    expect(tuitionFree(row(null, 24, "Domestic students pay no tuition; international candidates pay the full fee"))).toBe(false);
  });
  it("never takes a year for a price", () => {
    expect(tuitionOf(row(2027, 24))).toBeNull();
    expect(feeNumber("2027/28: EUR 13,400")).toBe(13400);
    expect(feeNumber("$96,088 total")).toBe(96088);
    expect(feeNumber("12 500 EUR")).toBe(12500);
    expect(feeNumber("not published for 2027")).toBeNull();
  });
});
