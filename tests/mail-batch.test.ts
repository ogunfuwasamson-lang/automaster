import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAIL_AGENT, MAIL_BATCH, MAIL_PARALLEL, REPORT_AGENT, mailDrainNeeded, pooled, staleDigest, staleReport } from "@/lib/mail-batch";
import { getsWeekly } from "@/lib/weekly-recipients";

// review, Capacity: the morning digests and Monday emails go out a hundred a minute, not behind every other job
describe("mail drain", () => {
  it("runs a few at a time and keeps the order of results", async () => {
    let now = 0;
    let most = 0;
    const out = await pooled([5, 1, 4, 2, 3, 6, 1], MAIL_PARALLEL, async (n) => {
      now++;
      most = Math.max(most, now);
      await new Promise((r) => setTimeout(r, n * 3));
      now--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30, 60, 10]);
    expect(most).toBe(MAIL_PARALLEL);
    expect(await pooled([], 3, async (n: number) => n)).toEqual([]);
  });
  it("starts when mail is due and fewer than a batch are being sent", () => {
    expect(mailDrainNeeded(0, 0)).toBe(false);
    expect(mailDrainNeeded(5000, 0)).toBe(true);
    expect(mailDrainNeeded(5000, MAIL_BATCH)).toBe(false);
  });
  it("is how digests and Monday reports are queued, each person once, with a handler", () => {
    const digest = readFileSync("src/lib/digest.ts", "utf8");
    const weekly = readFileSync("src/lib/weekly.ts", "utf8");
    expect(digest).toMatch(/agent: MAIL_AGENT, task: "digest", idempotencyKey: `digest:\$\{p\.id\}:/);
    expect(weekly).toMatch(/agent: REPORT_AGENT, task: "weekly", idempotencyKey: `weekly:\$\{id\}:/);
    const handlers = readFileSync("src/agents/system.ts", "utf8");
    for (const k of [`${MAIL_AGENT}.digest`, `${MAIL_AGENT}.remind`, `${REPORT_AGENT}.weekly`]) expect(handlers).toContain(`"${k}":`);
  });
  // 12 to 21 dec 2026: AI credit was out, and the worker returned before it started the mail drain
  it("goes out while AI is paused, and only what no AI writes", () => {
    const worker = readFileSync("src/app/api/worker/route.ts", "utf8");
    const pause = worker.indexOf("if (pausedUntil > Date.now())");
    expect(pause).toBeGreaterThan(0);
    expect(worker.indexOf("kickDrain(MAIL_AGENT)")).toBeLessThan(pause);
    expect(worker.indexOf("kickDrain(REPORT_AGENT)")).toBeGreaterThan(pause);
    const drain = readFileSync("src/app/api/worker/drain/route.ts", "utf8");
    expect(drain).toContain("only !== MAIL_AGENT && (await aiPausedUntil()");
    for (const f of ["src/lib/digest.ts", "src/lib/today-data.ts", "src/lib/activity.ts"]) expect(readFileSync(f, "utf8")).not.toMatch(/runStructured|@\/lib\/llm|@\/lib\/research/);
  });
  it("drops a digest that waited past its morning", () => {
    const now = Date.parse("2026-12-22T18:00:00Z");
    expect(staleDigest("2026-12-22T06:05:00Z", now)).toBe(false);
    expect(staleDigest("2026-12-22T05:55:00Z", now)).toBe(true);
    expect(staleDigest(undefined, now)).toBe(false);
  });
});

describe("who gets the Monday report", () => {
  const now = Date.parse("2026-12-28T07:00:00Z");
  it("goes to people with an application in progress, however long they've been away", () => {
    expect(getsWeekly({ inProgress: true, lastSeen: null }, now)).toBe(true);
  });
  it("goes to people here in the last two weeks, and nobody else", () => {
    expect(getsWeekly({ inProgress: false, lastSeen: "2026-12-14T08:00:00Z" }, now)).toBe(true);
    expect(getsWeekly({ inProgress: false, lastSeen: "2026-12-13T07:00:00Z" }, now)).toBe(false);
    expect(getsWeekly({ inProgress: false, lastSeen: null }, now)).toBe(false);
  });
});

describe("a Monday report that waited", () => {
  it("is dropped after three days, and by the agent itself", () => {
    const monday = "2026-12-28T07:00:00Z", at = (iso: string) => staleReport(monday, Date.parse(iso));
    expect([at("2026-12-28T09:00:00Z"), at("2026-12-31T06:59:00Z"), at("2026-12-31T07:01:00Z"), staleReport(null)]).toEqual([false, false, true, false]);
    const system = readFileSync("src/agents/system.ts", "utf8");
    for (const t of ["report.weekly", "mail.weekly", "system.weekly"]) expect(system).toContain(`"${t}": monday`);
  });
});
