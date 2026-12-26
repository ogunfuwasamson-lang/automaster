// a school that asks for nothing to be written: its application moves on once its plan is finished, and can be signed.
// 18 of them waited for essays that were never coming (26 dec 2026)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, told: [] as Record<string, unknown>[], ran: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.told.push(n), resolve: async () => {} }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e" }));
vi.mock("@/lib/deadline-check", () => ({ closedNow: async () => null }));
vi.mock("@/agents/runner", () => ({ queueRunner: async (_: string, id: string) => void S.ran.push(id) }));

import { approvePacket } from "@/lib/approve-packet";
import { planFor, type PlanInput } from "@/lib/app-plan";
import { noEssays } from "@/lib/no-essays";
import { markReadyForReview, readyWithoutEssays } from "@/lib/review-ready";

type Row = Record<string, unknown>;
const basics = { legal_first_name: "Ada", legal_last_name: "Obi", date_of_birth: "2000-01-02", phone: "+234 803 555 0100", address_line1: "1 Marina", city: "Lagos", country: "Nigeria" };
const programme = { name: "MSc Management", schools: { name: "Harbourview University" } };
const plan = (id: string, prompts: string): Row => ({ id: `e-${id}`, application_id: id, action: "application.planned", created_at: "2026-12-10T00:00:00Z", context: { essays: 0, prompts } });
const art = (id: string, kind: string, version = 1): Row => ({ id: `${kind}-${id}`, application_id: id, kind, title: kind, current_version: version, artifact_versions: [{ version, author: "agent:writer", user_approved_at: null, critique: null, content: "x" }] });
// an application, with its pieces under it as the database hands them over
const app = (id: string, o: Row = {}, arts: Row[] = [art(id, "strategy"), art(id, "fee_plan")]): Row => ({ id, user_id: "ada", status: "preparing", target_deadline: "2027-02-01", program_id: "p1", programs: programme, artifacts: arts, ...o });
const row = (id: string) => S.db.tables.applications.find((a) => a.id === id)!;

function put(apps: Row[], events: Row[], jobs: Row[] = []) {
  S.db = memoryDb({ applications: apps, artifacts: apps.flatMap((a) => a.artifacts as Row[]), events, jobs, profiles: [{ id: "ada", portal_details: basics }], grants: [{ user_id: "ada", capability: "submit", mode: "auto" }] });
}
beforeEach(() => {
  S.told = [];
  S.ran = [];
});

describe("what a school that asks for no essays is told apart by", () => {
  it("is a finished plan with nothing to write, and whether the school's pages said so", async () => {
    put([app("sure"), app("unsure"), app("old"), app("essay", {}, [art("essay", "strategy"), art("essay", "personal_statement")]), app("noplan", {}, [])], [plan("sure", "yes"), plan("unsure", "unknown"), plan("old", "last_cycle"), plan("essay", "yes")]);
    expect(await Promise.all(["sure", "unsure", "old", "essay", "noplan"].map((id) => noEssays(id)))).toEqual(["none", "unsure", "unsure", null, null]);
  });
  it("waits while the plan is being made again, and never for the job that asks", async () => {
    put([app("a")], [plan("a", "yes")], [{ id: "j1", agent: "strategist", status: "running", payload: { applicationId: "a" } }]);
    expect([await noEssays("a"), await noEssays("a", "j1")]).toEqual([null, "none"]);
  });
});

describe("it goes to the applicant to sign", () => {
  it("as soon as the plan is finished, with words that fit", async () => {
    put([app("sure"), app("unsure")], [plan("sure", "yes"), plan("unsure", "unknown")]);
    expect([await markReadyForReview("ada", "sure"), await markReadyForReview("ada", "unsure")]).toEqual([true, true]);
    expect([row("sure").status, row("unsure").status]).toEqual(["ready_for_review", "ready_for_review"]);
    expect(S.told[0]).toMatchObject({ title: "Harbourview University: ready for you to sign", body: expect.stringContaining("asks for no essays") });
    expect(S.told[1].body).toContain("Look at the school's application page");
    for (const t of S.told) expect(t.body).not.toMatch(/drafted|undefined|null/);
  });
  it("and so do the ones that have waited, except where the date has passed or there's something to write", async () => {
    put(
      [app("waited"), app("late", { target_deadline: "2026-12-01" }), app("undated", { target_deadline: null }), app("writing", {}, [art("writing", "strategy"), art("writing", "personal_statement", 0)]), app("planning", {}, [])],
      [plan("waited", "unknown"), plan("late", "yes"), plan("undated", "yes"), plan("writing", "yes")],
    );
    expect(await readyWithoutEssays("2026-12-26")).toBe(2);
    expect(S.db.tables.applications.map((a) => a.status)).toEqual(["ready_for_review", "preparing", "ready_for_review", "preparing", "preparing"]);
    expect(await readyWithoutEssays("2026-12-26")).toBe(0); // told once
    expect(S.told).toHaveLength(2);
  });
});

describe("signing it", () => {
  it("works where the school asks for no essays, and the agents take it from there", async () => {
    put([app("sure", { status: "ready_for_review" })], [plan("sure", "yes")]);
    expect(await approvePacket("ada", "sure", { via: "web" })).toEqual({ ok: true, runner: true });
    expect(row("sure")).toMatchObject({ status: "packet_approved", packet_snapshot: { pieces: [] } });
    expect(S.ran).toEqual(["sure"]);
  });
  it("asks them to look first where we couldn't confirm it", async () => {
    put([app("unsure", { status: "ready_for_review" })], [plan("unsure", "unknown")]);
    expect(await approvePacket("ada", "unsure", { via: "web" })).toMatchObject({ ok: false, error: expect.stringContaining("look at its application page") });
    expect(row("unsure").status).toBe("ready_for_review");
    expect(await approvePacket("ada", "unsure", { via: "web", noEssay: true })).toMatchObject({ ok: true });
  });
  it("never works before the plan is finished, or past an essay nobody has read", async () => {
    put([app("early", {}, []), app("essay", {}, [art("essay", "strategy"), art("essay", "personal_statement")])], [plan("essay", "yes")]);
    expect(await approvePacket("ada", "early", { via: "web", noEssay: true })).toMatchObject({ ok: false, error: expect.stringContaining("still finding out") });
    expect(await approvePacket("ada", "essay", { via: "web", noEssay: true })).toMatchObject({ ok: false, error: expect.stringContaining("approve these first") });
    expect(S.ran).toEqual([]);
  });
});

it("the steps still to come don't mention essays there are none of", () => {
  const steps = (status: string) => planFor({ status, essaysTotal: 0, essaysApproved: 0, essaysWorking: false, attested: false, runnerStatus: null, runnerNote: null, openQuestions: 0, fee: null, waiver: null, deadline: null } satisfies PlanInput);
  expect(steps("ready_for_review").map((x) => [x.key, x.state]).slice(0, 2)).toEqual([["research", "done"], ["sign", "now"]]);
  expect(steps("preparing").map((x) => x.key)).toContain("write");
});
