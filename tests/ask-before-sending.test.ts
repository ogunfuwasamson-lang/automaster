// an email the agents wrote waits for the student's yes, before anything is charged for it (audit, 23 dec 2026)
import { beforeEach, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, notes: [] as Record<string, unknown>[], gone: [] as unknown[], charged: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/gmail", () => ({ gmailConfigured: () => true, mailAccount: async () => ({ status: "active" }), MailAuthError: class extends Error {}, sendAs: async () => ({}) }));
vi.mock("@/lib/billing", () => ({ coverRequest: async () => (S.charged++, null), chargeRequestSent: async () => {} }));
vi.mock("@/lib/wallet", () => ({ releaseRequest: async () => 0 }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.notes.push(n), resolve: async (_: string, k: unknown) => void S.gone.push(k) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/school-memory", () => ({ learnSent: async () => {} }));

import { schedule } from "@/lib/outbox";

const mail = (id: string) => ({ id, user_id: "u1", thread_id: "t1", direction: "out", status: "draft", purpose: "reference_request", subject: "A reference for Ada", body: "b", to_email: `${id}@uni.edu`, threads: { application_id: "a1", applications: { programs: { school_id: "s1" } } } });
beforeEach(() => {
  S.db = memoryDb({ messages: [mail("m1"), mail("m2")], ripcords: [], grants: [{ user_id: "u1", capability: "email.new_contact", mode: "approve", undo_seconds: 600, ceiling_cents: null, rate_limit: null }] });
  Object.assign(S, { notes: [], gone: [], charged: 0 });
});

it("doesn't send or charge on the agents' say-so, and tells the student it's ready", async () => {
  expect(await schedule("u1", "m1", "agent")).toMatchObject({ ok: false, needsApproval: true });
  await schedule("u1", "m2", "agent");
  expect(S.db.tables.messages.map((m) => m.status)).toEqual(["draft", "draft"]);
  expect(S.charged).toBe(0);
  // two referees, one notice: the same key both times
  expect(new Set(S.notes.map((n) => n.key))).toEqual(new Set(["send:a1:reference_request"]));
  expect(S.notes[0]).toMatchObject({ title: "Read and send your email to your referees", href: "/messages?m=m1" });
});
it("sends on theirs, and the notice goes with the last one", async () => {
  expect(await schedule("u1", "m1", "user")).toMatchObject({ ok: true });
  expect(S.gone).toEqual([]);
  expect(await schedule("u1", "m2", "user")).toMatchObject({ ok: true });
  expect(S.gone).toEqual(["send:a1:reference_request"]);
  expect(S.db.tables.messages.every((m) => m.status === "scheduled" && m.approved_by_user_at)).toBe(true);
});
it("still lets someone who chose it send without asking", async () => {
  S.db.tables.grants[0].mode = "auto_undo";
  expect(await schedule("u1", "m1", "agent")).toMatchObject({ ok: true });
  expect(S.notes).toEqual([]);
});
