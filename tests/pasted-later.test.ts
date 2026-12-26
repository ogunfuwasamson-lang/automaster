// an email from a school that the agents couldn't read when it was handed over: it's kept, read as soon as they can,
// and the applicant hears either way
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>,
  read: null as unknown as (o: { prompt: string }) => Promise<{ output: { actions: object[] } }>,
  asked: [] as string[],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "u1" }, sb: S.db }) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/requeue", () => ({ resumeAfterMailConnected: async () => 0 }));
vi.mock("@/lib/calendar", () => ({ sendInvite: async () => false }));
vi.mock("@/lib/llm", () => ({ runStructured: (o: { prompt: string }) => (S.asked.push(o.prompt), S.read(o)) }));

import { NextRequest } from "next/server";
import { AiUnavailable } from "@/lib/ai-health";
import { system } from "@/agents/system";
import type { Job } from "@/lib/queue";
import { POST } from "@/app/api/followups/paste/route";

const text = "Dear Ada,\nPlease send us your transcript by 12 March 2027.\nRegards, Halden admissions";
const paste = (applicationId?: string) => POST(new NextRequest("https://tryivyward.com/api/followups/paste", { method: "POST", body: JSON.stringify({ text, applicationId }), headers: { "content-type": "application/json" } }));
const rows = (t: string) => S.db.tables[t] ?? [];
const run = () => { const j = rows("jobs")[0]; return system[`${j.agent}.${j.task}`]({ ...j, id: j.id, user_id: j.user_id, payload: j.payload } as unknown as Job); };
const todo = { kind: "upload_document", title: "Send your transcript", link: -1, act_online: false, event_start: "", timezone: "", duration_minutes: 0, deadline: "2027-03-12", why: "They can't decide without it.", unlocks: "none" };
const app = "5d3f1f0e-9d0c-4b47-9f0b-0c8d2f6b7a11";

beforeEach(() => {
  S.asked = [];
  S.db = memoryDb({ pasted_mail: [], jobs: [], notifications: [], followups: [], applications: [{ id: app, user_id: "u1", programs: { schools: { name: "Halden" } } }], conversations: [], messages: [], approvals: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("an email handed over while the agents can't read it", () => {
  for (const [why, fault] of [["they're out", new AiUnavailable(Date.now() + 60_000)], ["the reading failed", new Error("overloaded")]] as const)
    it(`is kept for later when ${why}, once`, async () => {
      S.read = () => Promise.reject(fault);
      const r = await paste(app);
      expect([r.status, await r.json()]).toEqual([202, { found: 0, items: [], later: true }]);
      expect(rows("pasted_mail")).toHaveLength(1);
      expect(rows("jobs").map((j) => [j.user_id, j.agent, j.task, j.payload])).toEqual([["u1", "system", "pasted", { mailId: rows("pasted_mail")[0].id }]]);
      expect(rows("notifications")).toHaveLength(0);
    });

  it("is read like any other when they're back, and what it asks for reaches them", async () => {
    S.read = () => Promise.reject(new AiUnavailable(Date.now() + 60_000));
    await paste(app);
    S.read = async () => ({ output: { actions: [todo] } });
    expect(await run()).toEqual({ found: 1 });
    expect(S.asked.at(-1)).toContain("school: Halden");
    expect(S.asked.at(-1)).toContain("send us your transcript");
    expect(rows("followups").map((f) => [f.title, f.application_id, f.deadline])).toEqual([["Send your transcript", app, "2027-03-12"]]);
    expect(rows("notifications").map((n) => n.title)).toEqual(["Halden: Send your transcript"]);
  });

  it("says so when there was nothing in it to do", async () => {
    S.read = () => Promise.reject(new Error("overloaded"));
    await paste();
    S.read = async () => ({ output: { actions: [] } });
    expect(await run()).toEqual({ found: 0 });
    expect(rows("notifications").map((n) => [n.title, n.href])).toEqual([["Nothing to do in the email you shared", "/messages"]]);
  });

  it("does nothing with one that's gone, or that isn't theirs", async () => {
    S.read = () => Promise.reject(new Error("overloaded"));
    await paste();
    rows("pasted_mail")[0].user_id = "u2";
    expect(await run()).toEqual({ skipped: "the email is gone" });
    expect(S.asked).toHaveLength(1);
  });

  it("waits again, without a word to them, while the agents are still out", async () => {
    S.read = () => Promise.reject(new AiUnavailable(Date.now() + 60_000));
    await paste();
    await expect(run()).rejects.toBeInstanceOf(AiUnavailable);
    expect(rows("notifications")).toHaveLength(0);
  });

  it("is answered at once when it can be read, and past their monthly allowance it isn't queued", async () => {
    S.read = async () => ({ output: { actions: [] } });
    expect(await (await paste()).json()).toEqual({ found: 0, items: [] });
    S.read = () => Promise.reject(new Error("budget: user u1 over $0.50"));
    expect((await paste()).status).toBe(500);
    expect(rows("jobs")).toHaveLength(0);
  });
});
