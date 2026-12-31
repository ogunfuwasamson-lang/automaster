import { describe, expect, it } from "vitest";
import data from "@/content/checked-dates.json";
import { checkedDate } from "@/lib/checked-dates";

const read = { checked: "2026-12-31", programmes: { a: { date: "2027-02-01", page: "https://example.edu/dates" }, b: { out: "closed" as const, page: "https://example.edu/dates" }, d: { doubt: true as const, page: "https://example.edu/dates" } } };

describe("a closing date read on the school's own page", () => {
  it("counts until its day has passed, and then the course has closed", () => {
    expect(checkedDate("a", "2026-12-31", read)?.date).toBe("2027-02-01");
    expect(checkedDate("a", "2027-02-01", read)?.date).toBe("2027-02-01");
    expect(checkedDate("a", "2027-02-02", read)).toEqual({ out: "closed", page: "https://example.edu/dates" });
    expect(checkedDate("b", "2027-01-20", read)?.out).toBe("closed");
  });
  it("is forgotten after six weeks, when the library has been checked again", () => {
    expect(checkedDate("b", "2027-02-14", read)?.out).toBe("closed");
    expect(checkedDate("b", "2027-02-15", read)).toBeNull();
  });
  it("says nothing about a course nobody read", () => {
    expect(checkedDate("c", "2026-12-31", read)).toBeNull();
    expect(checkedDate(null, "2026-12-31", read)).toBeNull();
  });
  it("says when no official page gave the day, and holds no other day for it", () => {
    expect(checkedDate("d", "2026-12-31", read)).toEqual({ doubt: true, page: "https://example.edu/dates" });
    expect(checkedDate("d", "2027-02-15", read)).toBeNull();
  });
  it("only holds real days, each with the official page it's on", () => {
    expect(data.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const [id, x] of Object.entries(data.programmes as Record<string, { date?: string; out?: string; doubt?: boolean; page: string }>)) {
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(x.page).toMatch(/^https?:\/\/\S+$/);
      expect([x.date, x.out, x.doubt].filter(Boolean)).toHaveLength(1);
      if (x.date) expect(new Date(`${x.date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(x.date);
      if (x.out) expect(["closed", "gone", "unknown"]).toContain(x.out);
    }
  });
});
