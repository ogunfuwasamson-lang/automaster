// the money path: a payment and its credits are recorded together, a failure is never swallowed (the webhook answers
// 500 and Bachs sends it again), an underpaid checkout reaches a person, and an email that went out never goes twice
import { beforeEach, describe, expect, it, vi } from "vitest";

const S = vi.hoisted(() => ({
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  record: { data: "new" as unknown, error: null as null | { message: string } },
  rows: {} as Record<string, unknown>,
  alerts: [] as string[],
  notes: [] as string[],
  failures: [] as string[],
  unlocked: 0,
}));

function q(table: string) {
  const row = () => S.rows[table] ?? null;
  const p: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "in", "like", "ilike", "gte", "lte", "limit", "order", "or", "update", "delete", "upsert", "insert", "not"]) p[m] = () => p;
  p.maybeSingle = async () => ({ data: Array.isArray(row()) ? ((row() as unknown[])[0] ?? null) : row(), error: null });
  p.single = p.maybeSingle;
  p.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: Array.isArray(row()) ? row() : row() ? [row()] : [], error: null }).then(ok);
  return p;
}
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (t: string) => q(t),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      S.rpc.push({ fn, args });
      return fn === "record_payment" ? S.record : { data: 0, error: null };
    },
  }),
}));
vi.mock("@/lib/fx", () => ({ submissionAmounts: async () => ({ NGN: "10000" }) }));
vi.mock("@/lib/alerts", () => ({ alert: async (k: string) => void S.alerts.push(k) }));
vi.mock("@/lib/notify", () => ({ notify: async (n: { key: string }) => void S.notes.push(n.key), resolve: async () => {} }));
vi.mock("@/lib/events", () => ({ logEvent: async () => { throw new Error("events are down"); } }));
vi.mock("@/lib/caught", () => ({ noteFailure: async (n: string) => void S.failures.push(n) }));
vi.mock("@/lib/queue", () => ({ enqueue: async () => {} }));
vi.mock("@/lib/credit", () => ({ releaseHeld: async () => {} }));
vi.mock("@/lib/free-tier", () => ({ unlockAgents: async () => void S.unlocked++ }));
vi.mock("@/lib/wallet", () => ({ walletState: async () => ({ balance: 0, held: 0, expiring: null }), chargeRequest: async () => "ok", lowCreditNotice: async () => {}, settleApplication: async () => "ok" }));

import { applyCheckout, applyInvoice } from "@/lib/billing";
import { changedSinceSigning, essayLock } from "@/lib/signed";

const USER = "00000000-0000-0000-0000-00000000000a";
const pack = (over: Record<string, unknown> = {}) => ({ checkout_id: "chk_1", status: "completed", amount: "10000", currency: "NGN", metadata: { user_id: USER, kind: "pack" }, ...over });

beforeEach(() => {
  Object.assign(S, { rpc: [], record: { data: "new", error: null }, rows: {}, alerts: [], notes: [], failures: [], unlocked: 0 });
});

describe("a completed checkout", () => {
  it("records the payment and its 60 credits in one call, then unlocks the agents", async () => {
    expect(await applyCheckout(pack())).toMatchObject({ applied: true, recorded: true, kind: "pack" });
    const r = S.rpc.find((x) => x.fn === "record_payment")!;
    expect(r.args).toMatchObject({ ref: "chk_1", uid: USER, k: "pack", credits: 60, src: "pack" });
    expect(S.unlocked).toBe(1);
  });
  it("keeps the payment when a later step fails, and says so", async () => {
    expect((await applyCheckout(pack())).applied).toBe(true); // events are down in this test
    expect(S.failures).toContain("payments");
  });
  it("throws when the database refuses, so the payment provider tries again", async () => {
    S.record = { data: null, error: { message: "connection reset" } };
    await expect(applyCheckout(pack())).rejects.toThrow(/wasn't recorded/);
    expect(S.unlocked).toBe(0);
  });
  it("does nothing twice for a payment already on record", async () => {
    S.record = { data: "already", error: null };
    expect(await applyCheckout(pack())).toMatchObject({ applied: false, recorded: true });
    expect(S.unlocked).toBe(0);
  });
  it("tells a person and the payer when the amount is short, and adds nothing", async () => {
    expect(await applyCheckout(pack({ amount: "5000" }))).toMatchObject({ applied: false, recorded: false });
    expect(S.alerts).toEqual(["billing:underpaid:chk_1"]);
    expect(S.notes).toEqual(["payment:chk_1"]);
    expect(S.rpc).toEqual([]);
  });
  it("ignores one that isn't paid", async () => {
    expect(await applyCheckout(pack({ status: "open" }))).toMatchObject({ applied: false, recorded: false });
    expect(S.rpc).toEqual([]);
  });
});

describe("a monthly invoice", () => {
  const inv = { id: "inv_1", subscription: "sub_1", amount_paid: "14.99" };
  it("adds the new month's credits", async () => {
    S.rows = { profiles: { id: USER, plan_until: null }, billing_events: [] };
    expect(await applyInvoice(inv)).toEqual({ applied: true });
    expect(S.rpc[0].args).toMatchObject({ k: "renewal", credits: 160 });
  });
  it("doesn't credit the first month twice", async () => {
    S.rows = { profiles: { id: USER, plan_until: null }, billing_events: [{ reference: "chk_pro" }] };
    await applyInvoice(inv);
    expect(S.rpc[0].args).toMatchObject({ k: "renewal", credits: 0 });
  });
});

describe("a signed application", () => {
  it("locks its essays until it's reopened, and for good once it's sent", () => {
    expect(["preparing", "ready_for_review"].map(essayLock)).toEqual(["open", "open"]);
    expect(essayLock("packet_approved")).toBe("signed");
    expect(["submitted", "admitted", "rejected"].map(essayLock)).toEqual(["sent", "sent", "sent"]);
  });
  it("names the pieces that changed after signing", () => {
    const snap = { pieces: [{ artifact_id: "a", title: "Statement", version: 2 }, { artifact_id: "b", title: "CV", version: 1 }] };
    expect(changedSinceSigning(snap, [{ id: "a", current_version: 2 }, { id: "b", current_version: 1 }])).toEqual([]);
    expect(changedSinceSigning(snap, [{ id: "a", current_version: 3 }, { id: "b", current_version: 1 }])).toEqual(["Statement"]);
    expect(changedSinceSigning(snap, [{ id: "a", current_version: 2 }])).toEqual(["CV"]);
    expect(changedSinceSigning(null, [])).toEqual([]);
  });
});
