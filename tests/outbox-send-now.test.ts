// "Send it now": a letter waiting out its few minutes goes at once, and never twice
import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, logged: [] as Record<string, unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Record<string, unknown>) => (S.logged.push(e), "e"), recordOutcome: async () => {} }));

import { sendNow, waiverAsked } from "@/lib/outbox";

const row = (o: object = {}) => ({ id: "m1", user_id: "u1", status: "scheduled", attempts: 0, send_after: "2099-01-01T00:00:00Z", approved_by_user_at: null, ...o });
const now = () => S.db.tables.messages[0];
beforeEach(() => {
  S.logged = [];
  S.db = memoryDb({ messages: [row()] });
});

it("moves its time to now and writes down whose tap it was", async () => {
  expect(await sendNow("u1", "m1")).toBe(true);
  expect(Date.parse(now().send_after as string)).toBeLessThanOrEqual(Date.now());
  expect(now().approved_by_user_at).toBeTruthy();
  expect(S.logged[0]).toMatchObject({ userId: "u1", actor: "user", action: "email.scheduled" });
});
it("leaves a letter that's already on its way alone", async () => {
  S.db = memoryDb({ messages: [row({ attempts: 1 })] }); // sendDue has it: moving its time would send it twice
  expect(await sendNow("u1", "m1")).toBe(false);
  expect(now().send_after).toBe("2099-01-01T00:00:00Z");
  expect(S.logged).toEqual([]);
});
it("won't touch a draft, a sent letter or somebody else's", async () => {
  for (const o of [{ status: "draft" }, { status: "sent" }, { user_id: "u2" }]) {
    S.db = memoryDb({ messages: [row(o)] });
    expect(await sendNow("u1", "m1")).toBe(false);
  }
});

it("says a fee waiver was asked for only once its letter has gone", async () => {
  S.db = memoryDb({ applications: [{ id: "a1", user_id: "u1", fee_waiver_status: null }, { id: "a2", user_id: "u1", fee_waiver_status: "granted" }] });
  const of = (id: string) => S.db.tables.applications.find((a) => a.id === id)!.fee_waiver_status;
  await waiverAsked("u1", "a1", "scholarship_inquiry");
  await waiverAsked("u2", "a1", "fee_waiver");
  expect(of("a1")).toBeNull();
  await waiverAsked("u1", "a1", "fee_waiver");
  await waiverAsked("u1", "a2", "fee_waiver");
  expect([of("a1"), of("a2")]).toEqual(["requested", "granted"]); // a later letter doesn't undo a yes
  // the agent that drafts it no longer writes it down as asked for
  expect(readFileSync("src/agents/closer.ts", "utf8")).not.toContain("fee_waiver_status");
});
