import { beforeEach, describe, expect, it, vi } from "vitest";

// a storage bucket with one document folder holding 2,500 files, and one file at the top
const files = Array.from({ length: 2500 }, (_, i) => ({ name: `page-${String(i).padStart(4, "0")}.pdf`, id: `f${i}` }));
const removed: string[] = [];
let deleted = false;
let failRemove = false;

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
const chain = () => ({ update: () => chain(), eq: () => chain(), in: async () => ({ error: null }) });

vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: () => chain(),
    storage: { from: () => bucket },
    auth: { admin: { deleteUser: async () => ((deleted = true), { error: null }) } },
  }),
}));
vi.mock("@/lib/gmail", () => ({ disconnect: async () => {} }));
vi.mock("@/lib/gcal", () => ({ disconnectCalendar: async () => {} }));
vi.mock("@/lib/billing", () => ({ endSubscription: async () => {} })); // tests/pay-when-sent.test.ts

const { deleteAccount } = await import("@/lib/delete-account");

beforeEach(() => {
  removed.length = 0;
  deleted = false;
  failRemove = false;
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
});
