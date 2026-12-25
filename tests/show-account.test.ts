// the account the App Store's and Google Play's reviewers sign in with: whatever they press, nothing of it reaches a school
import { beforeEach, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, logged: [] as Record<string, unknown>[], mailed: [] as string[], opened: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Record<string, unknown>) => (S.logged.push(e), "e"), recordOutcome: async () => {} }));
vi.mock("@/lib/gmail", async (real) => ({ ...(await real<object>()), gmailConfigured: () => true, mailAccount: async () => null, sendAs: async (u: string) => (S.mailed.push(u), { id: "g1", threadId: "t1" }) }));
vi.mock("@/lib/billing", async (real) => ({ ...(await real<object>()), coverRequest: async () => null, chargeRequestSent: async () => {} }));
vi.mock("@/agents/runner", () => ({ runner: { "runner.run": async (j: { user_id: string }) => (S.opened.push(j.user_id), { outcome: "opened" }) }, queueRunner: async () => {} }));

import { HANDLERS } from "@/agents/index";
import { schedule, sendDue } from "@/lib/outbox";
import { isShowAccount, SHOW_NOTE } from "@/lib/show-account";
import { actionFor } from "@/lib/app/applications";
import { portalSentence } from "@/lib/portal-progress";

const letter = (user: string) => ({ id: `m-${user}`, user_id: user, thread_id: `t-${user}`, status: "draft", attempts: 0, direction: "out", to_email: "admissions@kingsbridge.example", subject: "Fee waiver", body: "Dear team", purpose: "fee_waiver", send_after: null, threads: { application_id: `a-${user}`, applications: null, contacts: null } });
beforeEach(() => {
  process.env.APP_REVIEW_EMAIL = " Reviewer@Example.com ";
  S.logged = [];
  S.mailed = [];
  S.opened = [];
  S.db = memoryDb({
    profiles: [{ id: "show", email: "reviewer@example.com" }, { id: "ada", email: "ada@example.com" }],
    applications: [{ id: "a-show", user_id: "show", status: "packet_approved", runner_status: "ready" }, { id: "a-ada", user_id: "ada", status: "packet_approved", runner_status: "ready" }],
    threads: [{ id: "t-show" }, { id: "t-ada" }],
    messages: [letter("show"), letter("ada")],
    ripcords: [], contacts: [],
  });
});

it("is one address, and nobody's when none is set", async () => {
  expect([await isShowAccount("show"), await isShowAccount("ada"), await isShowAccount("nobody")]).toEqual([true, false, false]);
  delete process.env.APP_REVIEW_EMAIL;
  expect(await isShowAccount("show")).toBe(false);
});
it("says so when it can't tell, instead of sending", async () => {
  S.db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: "away" } }) }) }) }) } as never;
  await expect(isShowAccount("someone new")).rejects.toThrow("whose account");
});
it("marks its letters as sent, and sends nothing", async () => {
  expect(await schedule("show", "m-show", "user")).toMatchObject({ ok: true }); // without a Gmail of its own
  expect(await schedule("ada", "m-ada", "user")).toEqual({ ok: false, reason: "connect your gmail to send from here" });
  S.db.tables.messages[0].send_after = "2020-01-01T00:00:00Z";
  expect(await sendDue()).toEqual([{ id: "m-show", ok: true }]);
  expect(S.db.tables.messages[0]).toMatchObject({ status: "sent", attempts: 1 });
  expect(S.mailed).toEqual([]);
});
it("never opens a school's site for it", async () => {
  const job = (user: string) => ({ id: "j", user_id: user, agent: "runner", task: "run", payload: { applicationId: `a-${user}` }, created_at: "" }) as never;
  expect(await HANDLERS["runner.run"](job("ada"))).toEqual({ outcome: "opened" });
  expect(await HANDLERS["runner.run"](job("show"))).toMatchObject({ skipped: expect.stringContaining("test account") });
  expect(S.opened).toEqual(["ada"]);
  expect(S.db.tables.applications[0]).toMatchObject({ runner_status: "needs_you", runner_note: SHOW_NOTE, runner_state: { reason: "test" } });
});
it("tells a reviewer why it stopped, and where to see a form being filled in", () => {
  // without a reason of its own this read "Ivyward is working on it", and a reviewer waited for something that never came
  const v = { status: "packet_approved", runnerStatus: "needs_you", reason: "test", note: SHOW_NOTE, school: "Kingsbridge" };
  expect(portalSentence(v)).toContain("This is a test account, so nothing is sent to Kingsbridge.");
  expect(actionFor({ id: "a", status: "packet_approved", reason: "test", who: "you", ready: 0, left: 0, asked: 0, closed: false })).toEqual({ label: "Watch a form being filled in", href: "/help" });
});
