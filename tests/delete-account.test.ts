import { beforeEach, describe, expect, it, vi } from "vitest";

// a storage bucket with one document folder holding 2,500 files, and one file at the top
const files = Array.from({ length: 2500 }, (_, i) => ({ name: `page-${String(i).padStart(4, "0")}.pdf`, id: `f${i}` }));
const removed: string[] = [];
let deleted = false;
let failRemove = false;
let order: string[] = []; // what happened, in the order it did
let bachsDown = false;
let googleDown = false;

const bucket = {
  list: vi.fn(async (prefix: string, o: { limit: number; offset: number }) => {
    const all = prefix === "u1" ? [{ name: "doc1", id: null }, { name: "cv.pdf", id: "top" }] : prefix === "u1/doc1" ? files : [];
    return { data: all.slice(o.offset, o.offset + o.limit), error: null };
  }),
  remove: vi.fn(async (paths: string[]) => {
    if (failRemove) return { data: null, error: { message: "storage is down" } };
    removed.push(...paths);
    return { data: [], error: null };
  }),
};
let failClear = false;
const touched: string[] = []; // what was asked of each table
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const chain = (table: string, did = ""): any => ({
  update: (v: object) => chain(table, `cleared ${Object.keys(v).join(",")}`),
  delete: () => chain(table, "deleted"),
  select: () => chain(table, "read"),
  eq: (k: string, v: string) => (touched.push(`${table} ${did} where ${k}=${v}`), chain(table, did)),
  in: async () => ({ error: null }),
  maybeSingle: async () => ({ data: { email: "Ada@Example.com" } }),
  then: (done: (r: { error: { message: string } | null }) => void) => done({ error: failClear && table === "billing_events" ? { message: "the database is busy" } : null }),
});

vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (table: string) => chain(table),
    storage: { from: () => bucket },
    auth: { admin: { deleteUser: async () => ((deleted = true), order.push("account deleted"), { error: null }) } },
  }),
}));
vi.mock("@/lib/gmail", () => ({ disconnect: async () => {} }));
vi.mock("@/lib/gcal", () => ({ disconnectCalendar: async () => {} }));
vi.mock("@/lib/apple-account", () => ({ revokeApple: async () => (order.push("Apple told"), true) }));
vi.mock("@/lib/billing", () => ({
  // tests/pay-when-sent.test.ts has what this one does
  endSubscription: async () => {
    if (bachsDown) throw new Error("the payment company is down");
    order.push("Pro ended");
  },
}));
vi.mock("@/lib/google-store", () => ({
  // and tests/google-store.test.ts has this one
  cancelGooglePro: async () => {
    if (googleDown) throw new Error("Google isn't answering");
    order.push("Google Play told");
    return 1;
  },
}));

const { deleteAccount } = await import("@/lib/delete-account");

beforeEach(() => {
  removed.length = 0;
  deleted = false;
  failRemove = false;
  order = [];
  bachsDown = false;
  googleDown = false;
  failClear = false;
  touched.length = 0;
});

// review S9: listings stop at 1,000 entries, so files past them stayed in storage after the account was gone
describe("deleting an account", () => {
  it("removes every stored file, past the first 1,000 in a folder", async () => {
    expect(await deleteAccount("u1")).toEqual({ ok: true });
    expect(removed).toHaveLength(2501);
    expect(removed).toContain("u1/doc1/page-2499.pdf");
    expect(removed).toContain("u1/cv.pdf");
    expect(deleted).toBe(true);
  });

  it("keeps the account when files can't be removed, so trying again finishes the job", async () => {
    failRemove = true;
    const r = await deleteAccount("u1");
    expect(r.ok).toBe(false);
    expect(deleted).toBe(false);
  });

  // the privacy page and /delete-account say what stays: a payment's amount, date and reference, and nothing that names them
  it("takes the payment company's record of who paid, and the address from the deadline emails", async () => {
    expect(await deleteAccount("u1")).toEqual({ ok: true });
    expect(touched).toContain("billing_events cleared raw where user_id=u1");
    expect(touched).toContain("alert_subscribers deleted where email=ada@example.com");
  });
  it("keeps the account when that can't be cleared", async () => {
    failClear = true;
    expect(await deleteAccount("u1")).toMatchObject({ ok: false, error: expect.stringMatching(/still there/) });
    expect(deleted).toBe(false);
  });

  // audit, 23 dec 2026: the account went, and the card kept being charged every month. What counts as a plan that can
  // still renew is in tests/pay-when-sent.test.ts
  it("ends Pro before anything else, wherever it was bought, then tells Apple", async () => {
    expect(await deleteAccount("u1")).toEqual({ ok: true });
    expect(order).toEqual(["Pro ended", "Google Play told", "Apple told", "account deleted"]);
  });
  it("deletes nothing while Pro can't be ended, and says so", async () => {
    bachsDown = true;
    expect(await deleteAccount("u1")).toMatchObject({ ok: false, error: expect.stringMatching(/Pro has stopped renewing/) });
    expect([deleted, removed.length, order]).toEqual([false, 0, []]);
  });
  it("nor while Google can't be asked to stop one bought in the Android app", async () => {
    googleDown = true;
    expect(await deleteAccount("u1")).toMatchObject({ ok: false, error: expect.stringMatching(/Pro has stopped renewing/) });
    expect([deleted, removed.length, order]).toEqual([false, 0, ["Pro ended"]]);
  });
});
