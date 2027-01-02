// a student's scholarships: the checked catalogue, which is free, and a paid search only when it finds too little
import { beforeEach, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, catalog: [] as { row: { id: string; name: string }; fit: string; why: string; score: number }[], jobs: [] as Record<string, unknown>[], logged: [] as Record<string, unknown>[], searched: 0, awards: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/funding-match", () => ({ matchCatalog: async () => S.catalog }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: Record<string, unknown>) => void S.jobs.push(j) }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Record<string, unknown>) => (S.logged.push(e), "e") }));
vi.mock("@/lib/scholarships", () => ({ autoStartScholarships: async () => 0 }));
vi.mock("@/lib/profile-store", async () => ({ getProfile: async () => (await import("@/lib/profile")).emptyProfile() }));
vi.mock("@/lib/research", () => ({ research: async () => (S.searched++, { text: "notes", sources: [], searches: 5 }) }));
vi.mock("@/lib/llm", () => ({ runStructured: async () => ({ output: { scholarships: S.awards }, runId: "r" }) }));

import { funding } from "@/agents/funding";
import { recon } from "@/agents/recon";
import { ENOUGH, enough, searchedLately } from "@/lib/award-search";
import { FREE_WORK } from "@/lib/free-work";

const some = (n: number, fit = "strong") => Array.from({ length: n }, (_, i) => ({ row: { id: `${fit}${i}`, name: `Award ${i}` }, fit, why: "open to your passport", score: 1 }));
const run = (h: typeof funding, task: string) => h[task]({ id: "j1", user_id: "u1", agent: "x", task, payload: {} } as never);
beforeEach(() => {
  S.db = memoryDb({ user_funding: [], events: [], jobs: [], funding_opportunities: [], profiles: [{ id: "u1", target_term: "fall-2027" }] });
  Object.assign(S, { catalog: [], jobs: [], logged: [], searched: 0, awards: [] });
});

it("lists what the catalogue holds, and searches no further when that's plenty", async () => {
  S.catalog = some(ENOUGH);
  await run(funding, "funding.awards");
  expect(S.db.tables.user_funding).toHaveLength(ENOUGH);
  expect(S.jobs).toEqual([]);
  expect(S.logged).toMatchObject([{ action: "scholarships.found", context: { catalog: ENOUGH, found: 0, searches: 0 } }]);
  expect((FREE_WORK as readonly string[]).includes("funding.awards")).toBe(true);
});
it("asks for a search when there's too little: long shots don't count", async () => {
  S.catalog = [...some(ENOUGH - 1), ...some(20, "long_shot")];
  expect(enough(S.catalog as never)).toBe(false);
  await run(funding, "funding.awards");
  expect(S.db.tables.user_funding.length).toBe(ENOUGH + 19); // what was found is theirs to see meanwhile
  expect(S.jobs).toMatchObject([{ agent: "recon", task: "scholarships" }]);
});
it("searches at most once a month", async () => {
  const now = new Date();
  S.db.tables.events = [{ user_id: "u1", action: "scholarships.found", context: { searches: 5 }, created_at: new Date(now.getTime() - 10 * 86_400_000).toISOString() }];
  expect(await searchedLately("u1", now)).toBe(true);
  await run(funding, "funding.awards");
  expect(S.jobs).toEqual([]);
  S.db.tables.events[0].created_at = new Date(now.getTime() - 40 * 86_400_000).toISOString();
  expect(await searchedLately("u1", now)).toBe(false);
  // one that only looked in the catalogue isn't a search
  S.db.tables.events = [{ user_id: "u1", action: "scholarships.found", context: { searches: 0 }, created_at: now.toISOString() }];
  expect(await searchedLately("u1", now)).toBe(false);
  S.db.tables.jobs = [{ user_id: "u1", agent: "recon", task: "scholarships", status: "queued" }];
  expect(await searchedLately("u1", now)).toBe(true);
});
it("a search already in the queue costs nothing once the catalogue has enough", async () => {
  S.catalog = some(ENOUGH);
  expect(await run(recon, "recon.scholarships")).toMatchObject({ found: 0, catalog: ENOUGH });
  expect(S.searched).toBe(0);
});
it("a search never overwrites what the catalogue checked", async () => {
  const held = { id: "c1", name: "Lakemoor Award", school_id: null, source_id: "s1", deadline: "2027-03-01", eligibility: "Everyone" };
  S.db.tables.funding_opportunities = [held, { id: "w1", name: "Aldermere Prize", school_id: null, source_id: null, deadline: null, eligibility: null }];
  const found = { sponsor: "", amount_note: "", amount_usd: "", deadline: "2027-09-09", requirements: "Something else", intl_eligible: "yes", url: "", fit: "strong", hook: "chess" };
  S.awards = [{ ...found, name: "Lakemoor Award" }, { ...found, name: "Aldermere Prize" }];
  await run(recon, "recon.scholarships");
  expect(S.searched).toBe(1);
  expect(held).toMatchObject({ deadline: "2027-03-01", eligibility: "Everyone" });
  expect(S.db.tables.funding_opportunities[1]).toMatchObject({ deadline: "2027-09-09" });
  expect(S.db.tables.user_funding.map((x) => x.opportunity_id)).toEqual(["c1", "w1"]);
});
