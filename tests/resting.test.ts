// while the agents are out on our side, anyone waiting for an answer reads that, and never that they should pay
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, fault: null as unknown as Error, breaks: () => Promise.reject(S.fault) as Promise<never> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "u1" }, sb: S.db }) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/requeue", () => ({ resumeAfterMailConnected: async () => 0 }));
vi.mock("@/lib/outbox", () => ({ schedule: async () => ({ ok: true }) }));
vi.mock("@/agents/interviewer", () => ({ interviewTurn: S.breaks }));
vi.mock("@/lib/practice", () => ({ practiceTurn: S.breaks }));
vi.mock("@/lib/scam-server", () => ({ assessText: S.breaks }));
vi.mock("@/lib/followups", () => ({ followupsIn: S.breaks }));
vi.mock("@/lib/llm", () => ({ runStructured: S.breaks }));

import { NextRequest } from "next/server";
import { AiUnavailable, RESTING } from "@/lib/ai-health";
import { POST as ask } from "@/app/api/interview/turn/route";
import { POST as practise } from "@/app/api/practice/route";
import { POST as scam } from "@/app/api/scam-check/route";
import { POST as paste } from "@/app/api/followups/paste/route";
import { POST as talk } from "@/app/api/threads/[id]/route";

const req = (body: object) => new NextRequest("https://tryivyward.com/api/x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const long = "Dear applicant, please send us your transcript through the portal by Friday. Regards, Admissions.";
const ways: [string, () => Promise<Response>][] = [
  ["asking Ivyward AI", () => ask(req({ text: "When is it due?" }))],
  ["practising", () => practise(req({ kind: "visa" }))],
  ["checking for a scam", () => scam(req({ text: long, kind: "email" }))],
  ["pasting an email", () => paste(req({ text: long }))],
  ["having a reply written", () => talk(req({ action: "draft_ai", intent: "reply" }), { params: Promise.resolve({ id: "t1" }) })],
];

beforeEach(() => {
  S.db = memoryDb({ threads: [{ id: "t1", user_id: "u1", subject: "Hi", application_id: null, contact_id: null, contacts: { email: "a@b.example" }, applications: null }], messages: [], profiles: [{ id: "u1", profile: {} }], events: [], pasted_mail: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("while the agents are out", () => {
  // paused already, and the first call that finds out
  for (const [when, fault] of [["paused", new AiUnavailable(Date.now() + 60_000)], ["the call that finds out", Object.assign(new Error("Your credit balance is too low to access the Anthropic API."), { status: 400 })]] as const)
    for (const [what, go] of ways)
      it(`${what} says they're resting (${when})`, async () => {
        S.fault = fault;
        const r = await go();
        expect([r.status, await r.json()]).toEqual([503, { error: RESTING, code: "resting" }]);
      });
  it("never mentions credit, a key or anything of theirs", () => {
    expect(RESTING).not.toMatch(/credit|pay|key|AI is paused|billing/i);
  });
  it("still tells other faults apart", async () => {
    S.fault = new Error("overloaded");
    for (const [what, go] of ways) expect((await (await go()).json()).code, what).toBeUndefined();
    S.fault = new Error("budget: user u1 over $0.50");
    expect((await ways[0][1]()).status).toBe(402); // their plan's monthly limit: more credits do help there
  });
});
