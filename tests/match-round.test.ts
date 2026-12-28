// the daily round (lib/match-round): everyone gets a shortlist and the awards they may apply for from what's already
// checked, with no AI
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogRow } from "@/lib/funding-catalog";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
const did: string[] = [];
let fits = true;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Row) => (did.push(`${e.userId}:${e.action}`), "") }));
vi.mock("@/lib/matches", () => ({ instantMatches: async () => (fits ? [{ programId: "p" }] : []) }));
vi.mock("@/lib/free-tier", () => ({ placeLibraryShortlist: async (id: string) => (did.push(`${id}:list`), 8) }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (t: string) => {
      let rows = [...(tables[t] ?? [])];
      let patch: Row | null = null;
      let most = Infinity;
      const q: Record<string, unknown> = {};
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      const run = () => (patch && rows.forEach((r) => Object.assign(r, patch)), rows.slice(0, most));
      Object.assign(q, {
        select: () => q,
        insert: async (r: Row) => ((tables[t] ??= []).push(r), { error: null }),
        upsert: (add: Row[]) => {
          const fresh = add.filter((r) => !(tables[t] ??= []).some((x) => x.user_id === r.user_id && x.opportunity_id === r.opportunity_id));
          tables[t].push(...fresh.map((r) => ({ status: "identified", ...r })));
          return { select: async () => ({ data: fresh, error: null }) };
        },
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => keep((r) => r[k] === v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
        gt: (k: string, v: string) => keep((r) => String(r[k]) > v),
        not: () => q,
        or: () => q,
        order: () => q,
        range: () => q,
        limit: (n: number) => ((most = n), q),
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (ok: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
      });
      return q;
    },
  }),
}));

const award = (id: string, over: Partial<CatalogRow> = {}): Row => ({
  id, name: `Award ${id}`, sponsor: null, category: "scholarship", provider_type: "government", institution: null, amount_max: null, amount_usd: null, currency: null, full_funding: true,
  deadline: null, status: "unknown", host_countries: ["DE"], levels: ["master"], fields: ["any"], nationalities: [], nationalities_excluded: [], intl_eligible: true, domestic_only: false, details: {}, source_id: "s", review_state: "reviewed", ...over,
} as Row);
const person = (id: string, over: Row = {}): Row => ({ id, profile: { identity: { citizenship: "Ethiopia" }, goals: { study_level: "masters", fields: ["Public health"] }, preferences: { regions: ["europe"] }, ...over } });
const NOW = new Date("2026-12-28T20:00:00Z");

beforeEach(async () => {
  did.length = 0;
  fits = true;
  vi.resetModules();
  tables = {
    billing_settings: [],
    profiles: [person("a"), person("b"), person("c", { preferences: {} }), person("d")],
    applications: [{ user_id: "b" }],
    ripcords: [{ user_id: "d", scope_kind: "all", active: true }],
    jobs: [],
    user_funding: [{ user_id: "a", opportunity_id: "1", status: "declined", fit: "strong" }],
    funding_opportunities: [award("1"), award("2"), award("3", { nationalities: ["NG"] }), award("4", { full_funding: null, host_countries: [] })],
  };
});

describe("the daily round", () => {
  it("gives a list to someone without one, and awards to everyone, changing nothing they have", async () => {
    const { matchRound } = await import("@/lib/match-round");
    expect(await matchRound(NOW)).toEqual({ people: 2, lists: 1, programmes: 8, awards: 3, done: true });
    expect(did).toEqual(["a:list", "a:funding.matched", "b:funding.matched"]);
    const of = (u: string) => tables.user_funding.filter((r) => r.user_id === u).map((r) => `${r.opportunity_id} ${r.status}`);
    expect(of("a")).toEqual(["1 declined", "2 identified"]); // the one they turned down stays turned down
    expect(of("b")).toEqual(["1 identified", "2 identified"]); // not another country's, not the long shot
    expect(of("c")).toEqual([]); // hasn't said where
    expect(of("d")).toEqual([]); // paused everything
  });

  it("runs once a day, and waits for nobody the agents are searching for", async () => {
    tables.jobs = [{ user_id: "a", agent: "recon", task: "discover", status: "queued" }];
    const { matchRound } = await import("@/lib/match-round");
    expect((await matchRound(NOW))?.lists).toBe(0);
    expect(await matchRound(NOW)).toBeNull();
    expect(await matchRound(new Date("2026-12-29T04:59:00Z"))).toBeNull();
    expect(await matchRound(new Date("2026-12-29T05:00:00Z"))).toMatchObject({ people: 2, awards: 0, done: true });
  });

  it("places no empty list when the library has nothing that fits", async () => {
    fits = false;
    const { matchRound } = await import("@/lib/match-round");
    expect(await matchRound(NOW)).toMatchObject({ lists: 0, programmes: 0 });
    expect(did).not.toContain("a:list");
  });

  it("carries on where the last call stopped", async () => {
    const { nextPlace } = await import("@/lib/match-round");
    expect(nextPlace(null, NOW)).toEqual({ day: "2026-12-28", after: "00000000-0000-0000-0000-000000000000" });
    const mid = JSON.stringify({ day: "2026-12-28", after: "b" });
    expect(nextPlace(mid, new Date("2026-12-29T00:01:00Z"))).toEqual({ day: "2026-12-28", after: "b" });
    expect(nextPlace("not json", NOW)?.day).toBe("2026-12-28");
  });
});
