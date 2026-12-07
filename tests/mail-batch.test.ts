import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAIL_AGENT, MAIL_BATCH, MAIL_PARALLEL, mailDrainNeeded, pooled } from "@/lib/mail-batch";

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
  it("is how digests and Monday emails are queued, each person once, with a handler", () => {
    const digest = readFileSync("src/lib/digest.ts", "utf8");
    const weekly = readFileSync("src/lib/weekly.ts", "utf8");
    expect(digest).toMatch(/agent: MAIL_AGENT, task: "digest", idempotencyKey: `digest:\$\{p\.id\}:/);
    expect(weekly).toMatch(/agent: MAIL_AGENT, task: "weekly", idempotencyKey: `weekly:\$\{p\.id\}:/);
    const handlers = readFileSync("src/agents/system.ts", "utf8");
    for (const t of ["digest", "weekly"]) expect(handlers).toContain(`"${MAIL_AGENT}.${t}": async`);
  });
});
