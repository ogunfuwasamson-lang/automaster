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

describe("the awards worth a student's time", () => {
  const award = (id: string, r: object = {}) => ({
    id, name: `Award ${id}`, sponsor: id, category: "scholarship", provider_type: "government", institution: null, amount_max: null, amount_usd: 10_000, currency: null, full_funding: null,
    deadline: "2027-02-01", status: "open", host_countries: ["CA"], levels: ["master"], fields: [], nationalities: [], nationalities_excluded: [], intl_eligible: true, domestic_only: false, details: {}, ...r,
  });
  const student = { identity: { citizenship: "Ethiopia" }, goals: { study_level: "masters", fields: ["Accounting"] }, preferences: { regions: ["canada"] } };
  it("keep the fully funded ones elsewhere in view when few in the places they chose pay for everything", async () => {
    const { bestAwards } = await import("@/lib/funding-match");
    const here = ["a", "b", "c", "d", "e", "f"].map((id) => award(id));
    const abroad = ["x", "y", "z"].map((id) => award(id, { full_funding: true, host_countries: ["HU"] }));
    const some = bestAwards([...here, ...abroad] as never, student, [], "2026-12-29");
    expect(some.filter((m) => m.outside).map((m) => m.row.id)).toEqual(["x", "y"]);
    expect(some.find((m) => m.outside)!.why).toContain("in Hungary, outside the places you chose");
    const paid = here.map((r, i) => (i < 2 ? { ...r, full_funding: true } : r));
    expect(bestAwards([...paid, ...abroad] as never, student, [], "2026-12-29").filter((m) => m.outside)).toEqual([]);
  });
  it("are a choice: a few from one funder and a few in one country come before the rest, in the same order", async () => {
    const { varied } = await import("@/lib/funding-match");
    const m = (id: string, sponsor: string, host: string) => ({ row: { id, sponsor, host_countries: [host] } });
    const china = Array.from({ length: 10 }, (_, i) => m(`c${i}`, "China Scholarship Council", "CN"));
    const list = [...china, m("k", "KAIST", "KR"), m("j", "MEXT", "JP"), m("h", "HKU", "HK")];
    expect(varied(list, 7).map((x) => x.row.id)).toEqual(["c0", "c1", "c2", "c3", "k", "j", "h"]);
    expect(varied(list, 10).map((x) => x.row.id)).toEqual(["c0", "c1", "c2", "c3", "c4", "c5", "c6", "k", "j", "h"]); // room left: the rest fill it
    expect(varied(china, 12)).toHaveLength(10); // nothing else fits them: all of it
    const sweden = Array.from({ length: 9 }, (_, i) => m(`s${i}`, `University ${i}`, "SE"));
    expect(varied([...sweden, m("d", "Aarhus", "DK")], 6).map((x) => x.row.id)).toEqual(["s0", "s1", "s2", "s3", "s4", "d"]);
  });
});
