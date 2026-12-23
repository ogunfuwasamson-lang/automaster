// an email Gmail accepted is never sent again because our own bookkeeping failed afterwards (audit, 22 dec 2026)
import { expect, it, vi } from "vitest";

const S = vi.hoisted(() => ({ sends: 0, updates: [] as Record<string, unknown>[], refuse: 0, failures: [] as string[], alerts: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/gmail", () => ({ sendAs: async () => (S.sends++, { id: "g1", threadId: "t1" }), MailAuthError: class extends Error {}, gmailConfigured: () => true, mailAccount: async () => ({ status: "active" }) }));
vi.mock("@/lib/guard", () => ({ guard: async () => ({ kind: "allow" }) }));
vi.mock("@/lib/billing", () => ({ coverRequest: async () => null, chargeRequestSent: async () => {} }));
vi.mock("@/lib/wallet", () => ({ releaseRequest: async () => 0 }));
vi.mock("@/lib/notify", () => ({ notify: async () => {} }));
vi.mock("@/lib/school-memory", () => ({ learnSent: async () => {} }));
vi.mock("@/lib/events", () => ({ logEvent: async () => { throw new Error("the events table is down"); }, recordOutcome: async () => {} }));
vi.mock("@/lib/caught", () => ({ noteFailure: async (n: string) => void S.failures.push(n), counted: () => () => undefined }));
vi.mock("@/lib/alerts", () => ({ alert: async (k: string) => void S.alerts.push(k) }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (t: string) => {
      let up: Record<string, unknown> | null = null;
      const p: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "lte", "order", "limit", "ilike", "gte"]) p[m] = () => p;
      p.update = (r: Record<string, unknown>) => ((up = r), p);
      p.upsert = () => p;
      const done = async () => {
        if (t === "messages" && up?.status === "sent" && S.refuse-- > 0) return { data: null, error: { message: "deadlock" } };
        if (t === "messages" && up) S.updates.push(up);
        return { data: t === "messages" ? { id: "m1", user_id: "u", attempts: 0, thread_id: "t", to_email: "aid@x.edu", subject: "s", body: "b", status: "scheduled", purpose: "aid_question", approved_by_user_at: "x", threads: null } : t === "ripcords" ? [] : {}, error: null };
      };
      p.maybeSingle = done;
      p.single = done;
      p.then = (ok: (v: unknown) => unknown) => done().then((r) => ok(up || t !== "messages" ? r : { data: [{ id: "m1", user_id: "u" }], error: null }));
      return p;
    },
  }),
}));

import { sendDue } from "@/lib/outbox";

it("marks it sent even when the first tries and the bookkeeping fail", async () => {
  S.refuse = 2;
  expect(await sendDue(1)).toEqual([{ id: "m1", ok: true }]);
  expect(S.sends).toBe(1);
  expect(S.updates.at(-1)).toMatchObject({ status: "sent", gmail_message_id: "g1" });
  expect(S.updates.some((u) => u.status === "failed" || u.status === "draft")).toBe(false);
  expect(S.failures).toEqual(["sentEmail"]);
  expect(S.alerts).toEqual([]);
});
it("alerts at once when it can't be written down at all", async () => {
  S.refuse = 9;
  await sendDue(1);
  expect(S.sends).toBe(2);
  expect(S.alerts).toEqual(["outbox:unrecorded"]);
}, 10_000);
