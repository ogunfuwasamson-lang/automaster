import { describe, expect, it } from "vitest";
import { SCHEDULE, dueKey, periodKey, type Task } from "@/lib/worker-schedule";

const TASKS = Object.keys(SCHEDULE) as Task[];
const at = (h: number, m: number, day = 7) => new Date(Date.UTC(2026, 11, day, h, m, 0));

// the worker's calls over a day, minute by minute (skipping the ones in `missed`), and when each task ran
function simulate(minutes: number[], last = new Map<Task, string>()) {
  const ran = new Map<Task, string[]>(TASKS.map((t) => [t, []]));
  for (const total of minutes) {
    const now = at(Math.floor(total / 60), total % 60);
    for (const t of TASKS) {
      const key = dueKey(t, now, last.get(t));
      if (!key) continue;
      last.set(t, key); // the claim
      ran.get(t)!.push(now.toISOString().slice(11, 16));
    }
  }
  return ran;
}
const DAY = Array.from({ length: 24 * 60 }, (_, i) => i);

describe("worker: when each recurring task runs in a day", () => {
  const ran = simulate(DAY);

  it("runs each daily task once, at its hour", () => {
    const daily = TASKS.filter((t) => SCHEDULE[t].period === "day");
    expect(Object.fromEntries(daily.map((t) => [t, ran.get(t)]))).toEqual({
      gmailWatch: ["00:00"],
      retention: ["01:00"],
      learning: ["02:00"],
      prices: ["03:00"],
      library: ["03:00"],
      indexnow: ["04:00"],
      redate: ["04:00"],
      fundingRecheck: ["05:00"],
      signedDue: ["06:00"],
      visaFacts: ["06:00"],
      thousandUsers: ["06:00"],
      moveDaily: ["07:00"],
      rekey: ["08:00"],
    });
  });

  it("runs the hourly tasks once an hour, at their minute", () => {
    expect(ran.get("payNudges")).toHaveLength(24);
    expect(ran.get("payNudges")!.every((t) => t.endsWith(":00"))).toBe(true);
    expect(ran.get("whatsapp")!.every((t) => t.endsWith(":20"))).toBe(true);
    expect(ran.get("calendarAsk")).toHaveLength(24);
    expect(ran.get("creatorPilot")).toHaveLength(24);
    expect(ran.get("creatorPilot")!.every((t) => t.endsWith(":15"))).toBe(true);
  });

  // review R1: these two were pinned to minutes the worker's 5-minute checks never reached
  it("runs the weekly-reminder pass every hour and the credit warning every half hour", () => {
    expect(ran.get("nudgeWaiting")).toHaveLength(24);
    expect(ran.get("nudgeWaiting")!.every((t) => t.endsWith(":05"))).toBe(true);
    expect(ran.get("creditWarning")).toHaveLength(48);
    expect(new Set(ran.get("creditWarning")!.map((t) => t.slice(3)))).toEqual(new Set(["10", "40"]));
  });

  it("lands every task on a minute the worker's 5-minute checks also use", () => {
    for (const t of TASKS) for (const hhmm of ran.get(t)!) expect(Number(hhmm.slice(3)) % 5).toBe(0);
  });
});

// review R2: one missed or slow call used to skip a daily task until the next day
describe("worker: a missed call doesn't skip a task", () => {
  it("runs a daily task on the next call after its minute", () => {
    const ran = simulate(DAY.filter((m) => m !== 3 * 60 && m !== 3 * 60 + 1));
    expect(ran.get("prices")).toEqual(["03:02"]);
    expect(ran.get("library")).toEqual(["03:02"]);
  });

  it("catches up once after an outage, without running twice", () => {
    const ran = simulate(DAY.filter((m) => m < 60 || m >= 10 * 60));
    for (const t of ["retention", "learning", "prices", "library", "indexnow", "fundingRecheck", "thousandUsers", "moveDaily"] as Task[]) {
      expect(ran.get(t)).toEqual(["10:00"]);
    }
    expect(ran.get("payNudges")).toHaveLength(15); // 00:00, then 10:00 to 23:00
  });

  it("runs only on the worker's daily backstop call when that's all there is", () => {
    const ran = simulate([6 * 60]); // vercel's 06:00 call alone
    expect(ran.get("fundingRecheck")).toEqual(["06:00"]);
    expect(ran.get("moveDaily")).toEqual([]);
  });

  it("doesn't run again on a second call in the same period", () => {
    const last = new Map<Task, string>();
    simulate([7 * 60], last);
    const again = simulate([7 * 60, 7 * 60 + 3, 23 * 60], last);
    expect(again.get("moveDaily")).toEqual([]);
  });

  it("runs again the next day", () => {
    const last = new Map<Task, string>([["moveDaily", "2026-12-06"]]);
    expect(dueKey("moveDaily", at(7, 0), last.get("moveDaily"))).toBe("2026-12-07");
    expect(dueKey("moveDaily", at(6, 59), last.get("moveDaily"))).toBeNull();
  });
});

describe("worker: period keys sort in time order", () => {
  it("compares as text across days, hours and half hours", () => {
    const half = { period: "half-hour", at: 10 } as const;
    const keys = [at(9, 10), at(9, 40), at(10, 10), at(23, 40), at(0, 10, 8)].map((d) => periodKey(half, d)!);
    expect([...keys].sort()).toEqual(keys);
    expect(periodKey({ period: "hour", at: 20 }, at(9, 19))).toBeNull();
  });
});

// review S6: the periods the founder chose, and the privacy page states
describe("retention: the oldest moment each kind is kept from", () => {
  it("keeps visits 13 months, AI text and finished jobs 90 days", async () => {
    const { cutoffs } = await import("@/lib/retention-rules");
    const c = cutoffs(new Date("2026-12-07T01:00:00Z"));
    expect(c.visits).toBe("2025-11-07T01:00:00.000Z");
    expect(c.aiText).toBe("2026-09-08T01:00:00.000Z");
    expect(c.jobs).toBe("2026-09-08T01:00:00.000Z");
  });
});
