// while the AI is down nobody loses their place in line: nothing that needs it is taken from the general queue, and work the
// AI refused goes back exactly where it was (25 dec 2026: every button an applicant pressed sent the oldest waiting paper half an
// hour back, behind work that had come later)
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

type Row = Record<string, unknown>;
const S = vi.hoisted(() => ({ db: null as unknown as object, tables: {} as Record<string, Record<string, unknown>[]>, work: async () => ({}) as unknown, tried: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e" }));
vi.mock("@/lib/alerts", () => ({ alert: async () => true }));
vi.mock("@/lib/kickoff", () => ({ shortlistFinished: async () => {} }));
vi.mock("@/lib/credit", () => ({ applicationOverCeiling: async () => false, inBackground: (f: () => unknown) => f(), recordCreditCycle: async () => {} }));
vi.mock("@/agents", () => {
  const does = async (job: { id: string }) => (S.tried.push(job.id), S.work());
  return { HANDLERS: { "intake.extract": does, "whatsapp.answer": does, "advisor.destinations": does } };
});

import { drain } from "@/lib/jobs";

const FRONT = "2000-01-02T00:00:01.000Z";
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const job = (id: string, agent: string, task: string, run_at: string): Row => ({ id, user_id: "u1", agent, task, payload: {}, status: "queued", attempts: 0, max_attempts: 3, run_at, last_error: null });
const paper = () => S.tables.jobs.find((j) => j.id === "paper")!;
const says = (key: string, value: string) => {
  S.tables.billing_settings = S.tables.billing_settings.filter((r) => r.key !== key).concat({ key, value });
};
const NO_CREDIT = "Your credit balance is too low to access the Anthropic API.";

beforeEach(() => {
  S.tried = [];
  S.work = async () => ({ ok: true });
  S.tables = { jobs: [job("later", "intake", "extract", at(-5)), job("paper", "intake", "extract", FRONT), job("message", "whatsapp", "answer", at(-1))], billing_settings: [], ripcords: [] };
  // the database's own rules for what may be taken (0061): a queue of its own or the general one, and while the AI is down
  // only the work named in lib/free-work
  const claim = async (fn: string, a: { max_jobs: number; only_agent?: string | null; tasks?: string[] }) => {
    const mayTake = (j: Row) => (fn === "claim_free_jobs" ? a.tasks!.includes(`${j.agent}.${j.task}`) : a.only_agent ? j.agent === a.only_agent : j.agent !== "runner");
    const due = S.tables.jobs.filter((j) => j.status === "queued" && String(j.run_at) <= new Date().toISOString() && mayTake(j));
    const mine = due.sort((x, y) => String(x.run_at).localeCompare(String(y.run_at))).slice(0, a.max_jobs);
    mine.forEach((j) => Object.assign(j, { status: "running", attempts: (j.attempts as number) + 1, locked_at: new Date().toISOString() }));
    return { data: mine.map((j) => ({ ...j })), error: null };
  };
  S.db = Object.assign(memoryDb(S.tables), { rpc: claim });
});

describe("while the AI is down", () => {
  it("takes nothing that needs it from the general queue, whatever anyone presses", async () => {
    says("ai_tripped_at", at(-20));
    says("ai_paused_until", at(-5)); // between one pause ending and the next check, too
    expect(await drain("inline-upload", 2)).toEqual([]);
    expect(S.tried).toEqual([]);
    expect(paper()).toMatchObject({ status: "queued", run_at: FRONT, attempts: 0 });
  });
  // 256 pieces of advice on where to apply use no AI, and stood still for two weeks (31 dec 2026)
  it("still does the work that needs none of it", async () => {
    says("ai_tripped_at", at(-20));
    S.tables.jobs.push(job("advice", "advisor", "destinations", at(-3)));
    await drain("worker", 5);
    expect(S.tried).toEqual(["advice"]);
    expect(paper()).toMatchObject({ status: "queued", run_at: FRONT, attempts: 0 });
  });
  // the every-minute worker stopped before its drain for as long as the pause lasted, so none of it ran (2 jan 2027)
  it("and the worker does it every minute, without waiting for the pause to end", async () => {
    S.tables.jobs.push(job("advice", "advisor", "destinations", at(-3)));
    await drain("free", 10, "free");
    expect(S.tried).toEqual(["advice"]);
    const worker = readFileSync("src/app/api/worker/route.ts", "utf8");
    const paused = worker.slice(worker.indexOf("if (pausedUntil > Date.now())"));
    expect(paused.slice(0, paused.indexOf("return NextResponse"))).toContain('drain("free", 10, "free")');
  });
  it("starts with whoever has waited longest once a test call works", async () => {
    says("ai_tripped_at", at(-20));
    says("ai_probe_ok_at", at(-1));
    await drain("worker", 1);
    expect(S.tried).toEqual(["paper"]);
    expect(paper().status).toBe("done");
  });
  it("puts the job that found out back exactly where it was", async () => {
    S.work = async () => {
      says("ai_tripped_at", new Date().toISOString()); // what lib/llm does with a refusal like this
      throw new Error(NO_CREDIT);
    };
    await drain("worker", 1);
    expect(paper()).toMatchObject({ status: "queued", run_at: FRONT, attempts: 0, last_error: NO_CREDIT });
    await drain("inline-upload", 2);
    expect(S.tried).toEqual(["paper"]); // and nobody tries it again until the AI answers
  });
  it("keeps WhatsApp's own queue going: one that's refused waits half an hour, so the ones behind it aren't held up", async () => {
    says("ai_tripped_at", at(-1));
    S.work = async () => Promise.reject(new Error(NO_CREDIT));
    await drain("inline-whatsapp", 3, "whatsapp");
    const m = S.tables.jobs.find((j) => j.id === "message")!;
    expect(S.tried).toEqual(["message"]);
    expect(Date.parse(m.run_at as string) - Date.now()).toBeGreaterThan(29 * 60_000);
  });
});

it("a refusal about something else still waits half an hour", async () => {
  S.work = async () => Promise.reject(new Error("the school's page asks for a billing address"));
  await drain("worker", 1);
  expect(Date.parse(paper().run_at as string) - Date.now()).toBeGreaterThan(29 * 60_000);
});
