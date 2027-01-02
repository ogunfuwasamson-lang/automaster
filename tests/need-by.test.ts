import { describe, expect, it } from "vitest";
import { bySoonest, closes, nextLine, waitingLine } from "@/lib/need-by";

const DAY = "2027-01-02";
describe("which school needs an answer, and by when", () => {
  it("says the day, and how near it is in the last week", () => {
    expect([closes("2027-01-25", DAY), closes("2027-01-09", DAY), closes("2027-01-03", DAY), closes("2027-01-02", DAY)]).toEqual(["closes on 25 January", "closes in 7 days, on 9 January", "closes tomorrow, on 3 January", "closes today, on 2 January"]);
    expect(closes("2027-12-15", DAY)).toBe("closes on 15 December 2027"); // far enough that the year matters
    expect([closes("2027-01-01", DAY), closes(null, DAY)]).toEqual([null, null]);
  });
  it("goes under the question", () => {
    expect(waitingLine("Lakemoor", "2027-01-09", DAY)).toBe("Lakemoor's form is waiting for this, and closes in 7 days, on 9 January.");
    expect(waitingLine("Lakemoor", null, DAY)).toBe("Lakemoor's form is waiting for this.");
    expect(waitingLine(null, null, DAY)).toBe("A school's form is waiting for this.");
    expect(nextLine({ school: "Lakemoor", closes: "2027-01-25" }, DAY)).toBe("Lakemoor's form asks for it, and closes on 25 January.");
    expect(nextLine(null, DAY)).toBeNull();
  });
  it("asks a school's form first, then an essay's, the soonest first, and one that has closed last", () => {
    const q = (id: string, essay: boolean, closes: string | null) => ({ id, essay, closes });
    const order = bySoonest([q("essay-late", true, "2027-03-01"), q("form-closed", false, "2026-12-30"), q("form-later", false, "2027-02-01"), q("essay-soon", true, "2027-01-05"), q("form-soon", false, "2027-01-20"), q("form-undated", false, null)], DAY);
    expect(order.map((x) => x.id)).toEqual(["form-soon", "form-later", "form-undated", "essay-soon", "essay-late", "form-closed"]);
  });
});
