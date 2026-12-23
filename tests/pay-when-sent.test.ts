// credits are spent when the school has something, and a deleted account is never charged again (audit, 23 dec 2026)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb> & { rpc?: unknown; auth?: unknown; storage?: unknown }, rpcs: [] as string[], uses: "ok", settle: "ok", allow: true, bachs: null as null | ((path: string, method?: string) => unknown), deleted: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/guard", () => ({ guard: async () => (S.allow ? { kind: "allow" } : { kind: "blocked", reason: "the agents are paused" }) }));
vi.mock("@/lib/bachs", () => ({ bachs: async (path: string, o?: { method?: string }) => S.bachs!(path, o?.method) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/notify", () => ({ notify: async () => {}, resolve: async () => {} }));
vi.mock("@/lib/alerts", () => ({ alert: async () => {} }));
vi.mock("@/lib/gmail", () => ({ disconnect: async () => {} }));
vi.mock("@/lib/gcal", () => ({ disconnectCalendar: async () => {} }));

import { submitDecision } from "@/lib/runner";
import { chargeSubmitted } from "@/lib/billing";
import { deleteAccount } from "@/lib/delete-account";

beforeEach(() => {
  S.db = memoryDb({
    applications: [{ id: "a1", user_id: "u1", status: "packet_approved", attested_at: "x", paid_at: null, packet_snapshot: null, artifacts: [], programs: { school_id: "s1", name: "MSc", schools: { name: "S" } } }],
    profiles: [{ id: "u1", bachs_subscription: null, plan_cancelled_at: null, bonus_submissions: 0 }],
    jobs: [],
  });
  S.db.rpc = async (fn: string, a: { hold?: boolean }) => {
    S.rpcs.push(fn === "use_credits" ? `use_credits:${a.hold ? "hold" : "spend"}` : fn);
    return { data: fn === "use_credits" ? S.uses : fn === "settle_credits" ? S.settle : fn === "credit_balance" ? 40 : "none", error: null };
  };
  S.db.auth = { admin: { deleteUser: async (id: string) => (S.deleted.push(id), { error: null }) } };
  S.db.storage = { from: () => ({ list: async () => ({ data: [], error: null }), remove: async () => ({ error: null }) }) };
  Object.assign(S, { rpcs: [], uses: "ok", settle: "ok", allow: true, deleted: [], bachs: () => ({}) });
});

describe("an application's credits", () => {
  it("aren't touched when the agents may not submit", async () => {
    S.allow = false;
    expect(await submitDecision("u1", "a1")).toMatchObject({ allowed: false, reason: "the agents are paused" });
    expect(S.rpcs).toEqual([]);
  });
  it("are set aside at the submit button, not spent", async () => {
    expect(await submitDecision("u1", "a1")).toMatchObject({ allowed: true });
    expect(S.rpcs).toEqual(["use_credits:hold"]);
    expect(S.db.tables.applications[0].paid_at).toBeNull();
  });
  it("are spent once the school has it, once", async () => {
    await chargeSubmitted("u1", "a1");
    expect(S.rpcs[0]).toBe("settle_credits");
    expect(S.db.tables.applications[0].paid_at).toBeTruthy();
    S.rpcs = [];
    await chargeSubmitted("u1", "a1");
    expect(S.rpcs).toEqual([]);
  });
});

describe("deleting an account with Pro", () => {
  beforeEach(() => void (S.db.tables.profiles[0].bachs_subscription = "sub_1"));
  it("stops the renewal first", async () => {
    const calls: string[] = [];
    S.bachs = (path, method) => (calls.push(`${method ?? "GET"} ${path}`), {});
    expect(await deleteAccount("u1")).toEqual({ ok: true });
    expect(calls).toEqual(["DELETE /v1/subscriptions/sub_1"]);
    expect(S.deleted).toEqual(["u1"]);
  });
  it("deletes nothing when the renewal can't be stopped", async () => {
    S.bachs = () => { throw new Error("bachs is down"); };
    expect(await deleteAccount("u1")).toMatchObject({ ok: false });
    expect(S.deleted).toEqual([]);
  });
  it("goes ahead when it's already over on their side", async () => {
    S.bachs = (_p, method) => { if (method === "DELETE") throw new Error("already canceled"); return { status: "canceled" }; };
    expect(await deleteAccount("u1")).toEqual({ ok: true });
  });
});
