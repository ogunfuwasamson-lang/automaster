// a student's referees, from the name they give to the email that waits for their yes (made-up people and schools)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

type Row = Record<string, unknown>;
const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, told: [] as Record<string, unknown>[], done: [] as unknown[], asked: [] as string[], jobs: [] as Record<string, unknown>[] }));
function joined() {
  const t = S.db.tables;
  for (const m of t.messages ?? []) Object.getOwnPropertyDescriptor(m, "threads") ?? Object.defineProperty(m, "threads", { get: () => t.threads.find((x) => x.id === m.thread_id), configurable: true });
  return S.db;
}
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => joined() }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.told.push(n), resolve: async (_: string, k: unknown) => void S.done.push(k) }));
vi.mock("@/lib/outbox", () => ({ schedule: async (_: string, id: string) => void S.asked.push(id) }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: Record<string, unknown>) => void S.jobs.push(j) }));
vi.mock("@/lib/events", () => ({
  logEvent: async (e: Row) => {
    const at = S.db.tables.events.length;
    S.db.tables.events.push({ id: `e${at}`, user_id: e.userId, action: e.action, application_id: e.applicationId ?? null, context: e.context ?? {}, created_at: new Date(1798000000000 + at * 1000).toISOString() });
    return `e${at}`;
  },
}));
vi.mock("@/lib/profile-store", () => ({ getProfile: async () => ({ identity: { full_name: "Tobi Ade" }, goals: { study_level: "masters" } }) }));
vi.mock("@/lib/doc-data", () => ({ refreshDocAsks: async () => {} }));
vi.mock("@/lib/llm", () => ({
  runStructured: async () => {
    throw new Error("no model writes these");
  },
}));

import { closer } from "@/agents/closer";
import { addReferees, lettersAsked, refereesShort } from "@/lib/referees-data";
import { FREE_WORK } from "@/lib/free-work";

const app = (id: string, school: string, due: string | null, more: Row = {}) => ({ id, user_id: "u1", status: "preparing", target_deadline: due, programs: { name: "MSc Finance (full time)", degree: "MSc", schools: { name: school } }, ...more });
const planned = (id: string, references: number | null, more: Row = {}) => ({ id: `p-${id}`, user_id: "u1", action: "application.planned", application_id: id, context: { references, ...more }, created_at: "2026-12-30T09:00:00Z" });
const ada = { id: "r1", user_id: "u1", name: "Ada Bello", email: "ada@example.edu", title: "Dr", organization: null, relationship: "Lecturer", created_at: "1" };
const femi = { id: "r2", user_id: "u1", name: "Femi Cole", email: "femi@example.com", title: null, organization: null, relationship: "Manager", created_at: "2" };
const letters = () => S.db.tables.messages as { to_email: string; subject: string; body: string; status: string; id: string }[];
const write = (payload: Row = {}) => closer["closer.reference_requests"]({ id: "j", user_id: "u1", agent: "closer", task: "reference_requests", payload } as never);

beforeEach(() => {
  S.db = memoryDb({ applications: [app("a1", "Lakemoor", "2099-03-15"), app("a2", "Westbrook", "2099-04-01"), app("a3", "Aldermere", null)], recommenders: [{ ...ada }, { ...femi }], events: [planned("a1", 2), planned("a2", 1), planned("a3", null)], threads: [], messages: [], documents: [] });
  Object.assign(S, { told: [], done: [], asked: [], jobs: [] });
});

describe("the emails", () => {
  it("go to each person once, about every school that takes letters, with no model", async () => {
    await write();
    expect(letters().map((m) => [m.to_email, m.subject])).toEqual([
      ["ada@example.edu", "Would you write me references for two applications?"],
      ["femi@example.com", "Would you write me a reference for Lakemoor?"],
    ]);
    expect(letters()[0].body).toContain("- MSc Finance at Lakemoor, closing 15 March 2099\n- MSc Finance at Westbrook, closing 1 April 2099");
    expect(letters()[0].body).not.toContain("Aldermere"); // no page says it takes any
    expect(S.asked).toEqual(letters().map((m) => m.id)); // each waits for their yes
    expect((FREE_WORK as readonly string[]).includes("closer.reference_requests")).toBe(true);
  });
  it("never ask the same person twice about the same school", async () => {
    await write();
    await write();
    expect(letters()).toHaveLength(2);
  });
  it("take a new school into the email that's still waiting to be read", async () => {
    await write();
    await write({ applicationId: "a3", count: 1 }); // its plan has just found the number
    expect(letters()).toHaveLength(2);
    expect(letters()[0].subject).toBe("Would you write me references for three applications?");
    expect(letters()[0].body).toContain("- MSc Finance at Aldermere");
    expect(S.asked).toHaveLength(2); // they're told once
    expect((await lettersAsked("u1")).find((l) => l.to_email === "ada@example.edu")?.apps.sort()).toEqual(["a1", "a2", "a3"]);
  });
  it("leave alone one they've changed, or sent, and write a short one about the new school", async () => {
    await write();
    letters()[0].body += "\nI'll call you on Friday.";
    letters()[0].status = "sent";
    await write({ applicationId: "a3", count: 1 });
    expect(letters()).toHaveLength(3);
    expect(letters()[0].body).toContain("on Friday");
    expect(letters()[2].body).toContain("I wrote to you about a reference. I'm also applying for the MSc Finance at Aldermere");
  });
  it("are one, not three, when three plans finish in the same minute", async () => {
    S.db.tables.events = [];
    await Promise.all([write({ applicationId: "a1", count: 1 }), write({ applicationId: "a2", count: 1 }), write({ applicationId: "a3", count: 1 })]);
    // each plan knows only its own number until it's logged: what matters is that nobody gets two drafts about one school
    const ours = letters().filter((m) => m.to_email === "ada@example.edu");
    expect(ours).toHaveLength(1);
  });
  it("aren't written for a school that has closed, takes none, or was let go", async () => {
    S.db.tables.applications = [app("a1", "Lakemoor", "2099-03-15", { status: "dropped" }), app("a2", "Westbrook", "2099-04-01")];
    S.db.tables.events = [planned("a1", 2), planned("a2", 0, { no_references: true })];
    expect(await write()).toMatchObject({ skipped: expect.any(String) });
    expect(letters()).toEqual([]);
    expect(S.told).toEqual([]);
  });
  it("ask for names when there's nobody to write to", async () => {
    S.db.tables.recommenders = [];
    await write();
    expect(letters()).toEqual([]);
    expect(S.told).toMatchObject([{ key: "referees", href: "/applications/a1#references" }]);
  });
});

describe("the people", () => {
  it("are added to the ones on file, and the emails follow", async () => {
    const r = await addReferees("u1", [{ name: "Dr Chidi Umeh", email: "Chidi@Example.edu", relationship: "Supervisor" }]);
    expect(r).toMatchObject({ added: 1, updated: 0 });
    expect(S.db.tables.recommenders.map((x) => x.email)).toEqual(["ada@example.edu", "femi@example.com", "chidi@example.edu"]);
    expect(S.jobs).toMatchObject([{ agent: "closer", task: "reference_requests" }]);
    expect(S.done).toEqual(["referees"]);
  });
  it("get the email they were missing, and nothing they have is lost", async () => {
    S.db.tables.recommenders = [{ ...ada, email: null }];
    expect(await addReferees("u1", [{ name: "Dr. Ada Bello", email: "ada@example.edu", relationship: "" }])).toMatchObject({ added: 0, updated: 1 });
    expect(S.db.tables.recommenders).toMatchObject([{ name: "Ada Bello", email: "ada@example.edu", relationship: "Lecturer" }]);
  });
  it("named in the chat without an email are kept, and nobody is written to", async () => {
    await addReferees("u1", [{ name: "Mrs Okoro", email: "", relationship: "Teacher" }, { name: "?", email: "" }], "chat");
    expect(S.db.tables.recommenders).toHaveLength(3);
    expect(S.jobs).toEqual([]);
  });
  it("are asked for while an application is short of them", async () => {
    S.db.tables.recommenders = [{ ...ada }];
    const short = await refereesShort("u1", ["a1", "a2", "a3"], "masters");
    expect([...short]).toEqual([["a1", { need: 2, more: 1, sure: true }], ["a3", { need: 2, more: 1, sure: false }]]);
  });
});
