// the awards everyone's matches are made from (lib/funding-match openAwards): read once, in the order that's quick
import { beforeEach, describe, expect, it, vi } from "vitest";

const asked: unknown[][] = [];
let reads = 0;
let fail = false;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: () => {
      const q: object = new Proxy(
        {},
        {
          get: (_, k: string) =>
            k === "then"
              ? (ok: (v: unknown) => unknown) => (reads++, Promise.resolve(fail ? { data: null, error: { message: "canceling statement due to statement timeout" } } : { data: [{ id: "a" }], error: null }).then(ok))
              : (...a: unknown[]) => (asked.push([k, ...a]), q),
        },
      );
      return q;
    },
  }),
}));

const NOW = Date.parse("2026-12-28T20:00:00Z");
beforeEach(() => {
  asked.length = reads = 0;
  fail = false;
  vi.resetModules();
});

describe("every open award", () => {
  it("is read in the order of the index that holds only these, which is quick on a table of 300,000", async () => {
    const { openAwards } = await import("@/lib/funding-match");
    await openAwards(NOW);
    expect(asked).toContainEqual(["eq", "intl_eligible", true]);
    expect(asked).toContainEqual(["not", "slug", "is", null]);
    expect(asked.filter((a) => a[0] === "order")).toEqual([["order", "slug"]]);
  });
  it("is read once for everyone who asks together, and kept for ten minutes", async () => {
    const { openAwards } = await import("@/lib/funding-match");
    const all = await Promise.all([openAwards(NOW), openAwards(NOW), openAwards(NOW)]);
    expect(all.map((r) => r.length)).toEqual([1, 1, 1]);
    await openAwards(NOW + 9 * 60_000);
    expect(reads).toBe(1);
    await openAwards(NOW + 11 * 60_000);
    expect(reads).toBe(2);
  });
  it("is asked for again after a read that failed", async () => {
    vi.useFakeTimers();
    const { openAwards } = await import("@/lib/funding-match");
    fail = true;
    const first = openAwards(NOW).then(() => "read", (e: Error) => e.message);
    await vi.runAllTimersAsync();
    expect(await first).toContain("timeout");
    fail = false;
    expect(await openAwards(NOW)).toHaveLength(1);
    vi.useRealTimers();
  });
});
