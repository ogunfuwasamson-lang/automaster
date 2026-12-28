// "Pause all" and "Resume" put back exactly what they stopped, however long it had waited, and a paper nobody is reading
// joins the line again (27 dec 2026: a pause of eight seconds lost four papers that had waited longer than two days)
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/events", () => ({ logEvent: async () => "" }));
vi.mock("@/lib/credit", () => ({ releaseHeld: async () => 0 }));
vi.mock("@/lib/notify", () => ({ resolve: async () => {} }));
vi.mock("@/lib/creators", () => ({ qualifyAccount: async () => false }));
// a job is a row, and asking twice under one key makes one
const enqueue = async (j: { userId: string; agent: string; task: string; payload?: Row; runAt?: Date; idempotencyKey?: string }) => {
  if (tables.jobs.some((r) => r.idempotency_key && r.idempotency_key === j.idempotencyKey)) return undefined;
  const id = `new-${tables.jobs.length}`;
  tables.jobs.push(job(id, { user_id: j.userId, agent: j.agent, task: j.task, payload: j.payload, run_at: j.runAt?.toISOString(), idempotency_key: j.idempotencyKey }));
  return id;
};
vi.mock("@/lib/queue", () => ({ enqueue }));
vi.mock("@/lib/jobs", () => ({ enqueue }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (t: string) => {
      let rows = [...(tables[t] ?? [])];
      let patch: Row | null = null;
      const q: Record<string, unknown> = {};
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      Object.assign(q, {
        select: () => q,
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => keep((r) => r[k] === v),
        neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
        is: (k: string, v: unknown) => keep((r) => (r[k] ?? null) === v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
        lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
        gte: (k: string, v: string) => keep((r) => r[k] != null && String(r[k]) >= v),
        order: (k: string) => ((rows = rows.sort((a, b) => String(a[k]).localeCompare(String(b[k])))), q),
        limit: () => q,
        range: () => q,
        then: (ok: (v: { data: Row[]; error: null }) => unknown) => {
          if (patch) rows.forEach((r) => Object.assign(r, patch));
          return Promise.resolve({ data: rows, error: null }).then(ok);
        },
      });
      return q;
    },
  }),
}));

const NOW = new Date("2026-12-28T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const job = (id: string, over: Row = {}): Row => ({
  id, user_id: "u", agent: "intake", task: "extract", payload: { documentId: id }, status: "queued", attempts: 0, run_at: daysAgo(1), created_at: daysAgo(1), last_error: null, finished_at: null, ...over,
});
const by = (id: string) => tables.jobs.find((j) => j.id === id)!;

describe("pausing and resuming", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    tables = { jobs: [], ripcords: [], documents: [], applications: [], live_sessions: [] };
  });

  it("puts back everything the pause stopped, where it was in line", async () => {
    const { holdWork, requeueAfterPause } = await import("@/lib/requeue");
    tables.jobs = [
      job("old", { run_at: "2000-01-01T00:00:07.000Z", created_at: daysAgo(9), attempts: 2, last_error: "AI is paused until 2026-12-28T10:00:00.000Z" }),
      job("later", { agent: "planner", task: "remind", payload: {}, run_at: "2027-01-09T09:00:00.000Z" }),
      job("later-still", { agent: "planner", task: "remind", payload: {}, run_at: "2027-01-16T09:00:00.000Z" }),
      job("digest", { agent: "mail", task: "digest" }),
      job("theirs", { user_id: "someone-else" }),
      job("gone", { status: "cancelled", last_error: "application deleted", finished_at: null }),
      job("before", { status: "cancelled", last_error: "paused by you", finished_at: daysAgo(4), payload: { documentId: "read-since" } }),
    ];
    await holdWork("u");
    expect(["old", "later", "later-still", "digest", "theirs"].map((id) => by(id).status)).toEqual(["cancelled", "cancelled", "cancelled", "queued", "queued"]);
    expect(await requeueAfterPause("u", NOW.toISOString())).toBe(3);
    expect(by("old")).toMatchObject({ status: "queued", run_at: "2000-01-01T00:00:07.000Z", attempts: 0, last_error: null, finished_at: null });
    expect(by("later")).toMatchObject({ status: "queued", run_at: "2027-01-09T09:00:00.000Z" });
    expect(by("later-still")).toMatchObject({ status: "queued", run_at: "2027-01-16T09:00:00.000Z" });
    // cancelled for good, or by a pause that ended long ago
    expect([by("gone").status, by("before").status]).toEqual(["cancelled", "cancelled"]);
    expect(tables.jobs).toHaveLength(7);
  });

  it("doesn't do the same work twice", async () => {
    const { holdWork, requeueAfterPause } = await import("@/lib/requeue");
    tables.jobs = [job("a", { payload: { documentId: "d1" } }), job("b", { payload: { documentId: "d1" }, run_at: daysAgo(0.5) }), job("c", { payload: { documentId: "d2" } })];
    await holdWork("u");
    tables.jobs.push(job("asked-again", { payload: { documentId: "d2" } })); // "Read it again" while paused
    expect(await requeueAfterPause("u", NOW.toISOString())).toBe(1);
    expect(tables.jobs.filter((j) => j.status === "queued").map((j) => j.id)).toEqual(["a", "asked-again"]);
  });

  it("still resumes a pause from before jobs carried the note", async () => {
    const { requeueAfterPause } = await import("@/lib/requeue");
    tables.jobs = [job("recent", { status: "cancelled" }), job("long-ago", { status: "cancelled", created_at: daysAgo(12), payload: {} })];
    expect(await requeueAfterPause("u", NOW.toISOString())).toBe(1);
    expect([by("recent").status, by("long-ago").status]).toEqual(["queued", "cancelled"]);
  });
});

describe("papers nobody is reading", () => {
  const paper = (id: string, over: Row = {}): Row => ({ id, user_id: "u", kind: "cv", status: "uploaded", created_at: daysAgo(4), ...over });
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    tables = { jobs: [], ripcords: [], documents: [], applications: [], live_sessions: [] };
  });

  it("puts them at the front of the line, once a day at most", async () => {
    const { sweepUnread } = await import("@/lib/document-register");
    tables.documents = [
      paper("lost"), paper("never", { kind: "transcript" }), paper("in-line"), paper("being-read"), paper("read", { status: "extracted" }), paper("unreadable", { status: "failed" }),
      paper("letter", { kind: "admission_letter" }), paper("receipt", { kind: "receipt" }), paper("just-now", { created_at: NOW.toISOString() }),
    ];
    tables.jobs = [job("1", { status: "cancelled", payload: { documentId: "lost" } }), job("2", { payload: { documentId: "in-line" } }), job("3", { status: "running", payload: { documentId: "being-read" } })];
    expect(await sweepUnread(NOW)).toBe(2);
    const made = tables.jobs.slice(3);
    expect(made.map((j) => (j.payload as Row).documentId)).toEqual(["lost", "never"]);
    expect(made.every((j) => j.run_at === "2000-01-01T00:00:00.000Z")).toBe(true);
    made.forEach((j) => (j.status = "cancelled")); // lost again the same day
    expect(await sweepUnread(NOW)).toBe(0);
    expect(await sweepUnread(new Date(NOW.getTime() + 86_400_000))).toBe(3); // the next day, and "just-now" is an hour old by then
  });

  it("leaves them while the applicant has the agents paused", async () => {
    const { sweepUnread } = await import("@/lib/document-register");
    tables.documents = [paper("a"), paper("b", { user_id: "v" }), paper("c", { user_id: "w" })];
    tables.ripcords = [
      { user_id: "u", scope_kind: "all", scope_value: null, active: true },
      { user_id: "v", scope_kind: "agent", scope_value: "intake", active: true },
      { user_id: "w", scope_kind: "school", scope_value: "s", active: true },
    ];
    expect(await sweepUnread(NOW)).toBe(1);
    expect(tables.jobs.map((j) => j.user_id)).toEqual(["w"]);
  });
});
