import { describe, expect, it } from "vitest";
import { extraDrains, hourSlot, inboxDue } from "@/lib/inbox-cadence";
import { chunks, every } from "@/lib/paging";

const at = (h: number, m: number) => new Date(Date.UTC(2026, 11, 7, h, m, 0));
const ids = Array.from({ length: 600 }, (_, i) => `${i.toString(16).padStart(8, "0")}-4b1c-4e7a-9d2f-${(i * 7919).toString(16).padStart(12, "0")}`);

describe("inbox: who is read when", () => {
  it("reads someone a school may write to soon in every 5-minute slot", () => {
    for (let m = 0; m < 60; m += 5) expect(inboxDue(ids[0], true, at(9, m))).toBe(true);
  });

  it("reads everyone else once an hour, in the same slot each hour", () => {
    for (const id of ids.slice(0, 50)) {
      const slots = Array.from({ length: 12 }, (_, i) => i * 5).filter((m) => inboxDue(id, false, at(9, m)));
      expect(slots).toHaveLength(1);
      expect(Array.from({ length: 12 }, (_, i) => i * 5).filter((m) => inboxDue(id, false, at(17, m)))).toEqual(slots);
    }
  });

  it("stays in its slot when a slow pass runs into the next minute", () => {
    const id = ids.find((x) => hourSlot(x) === 3)!;
    expect(inboxDue(id, false, at(9, 15))).toBe(true);
    expect(inboxDue(id, false, at(9, 17))).toBe(true); // tick at :15, pass reached :17
    expect(inboxDue(id, false, at(9, 20))).toBe(false);
  });

  it("spreads the hourly checks across the hour", () => {
    const per = new Array(12).fill(0);
    for (const id of ids) per[hourSlot(id)]++;
    expect(Math.min(...per)).toBeGreaterThan(600 / 12 / 2); // no slot gets less than half its share
    expect(Math.max(...per)).toBeLessThan((600 / 12) * 2);
  });
});

describe("worker: extra drains when jobs back up", () => {
  it("starts none when the drain kept up", () => {
    expect(extraDrains(0, 4)).toBe(0);
    expect(extraDrains(-3, 4)).toBe(0);
  });
  it("starts one per 5 due jobs, up to the limit", () => {
    expect(extraDrains(1, 4)).toBe(1);
    expect(extraDrains(5, 4)).toBe(1);
    expect(extraDrains(6, 4)).toBe(2);
    expect(extraDrains(300, 4)).toBe(4);
  });
  it("starts none when switched off or mis-set", () => {
    expect(extraDrains(50, 0)).toBe(0);
    expect(extraDrains(50, Number("not a number"))).toBe(0);
  });
});

describe("paging: past the database's 1,000 rows a request", () => {
  it("reads every page until a short one", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => i);
    const asked: [number, number][] = [];
    const got = await every<number>((from, to) => {
      asked.push([from, to]);
      return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
    });
    expect(got).toHaveLength(2500);
    expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("splits a long id list into requests of 200", () => {
    const parts = chunks(ids.slice(0, 450));
    expect(parts.map((p) => p.length)).toEqual([200, 200, 50]);
    expect(parts.flat()).toEqual(ids.slice(0, 450));
    expect(chunks([])).toEqual([]);
  });
});
