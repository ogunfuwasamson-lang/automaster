// a signed application marked as being worked on, with no job behind it, is picked up again (december 2026: one sat on
// "working on it" for three days after its job was cleared)
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
const queued: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/events", () => ({ logEvent: async () => "" }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: { payload: { applicationId: string } }) => void queued.push(j.payload.applicationId) }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (t: string) => {
      let rows = [...(tables[t] ?? [])];
      const q: Record<string, unknown> = {};
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      Object.assign(q, {
        select: () => q,
        update: (patch: Row) => ({ eq: async (k: string, v: unknown) => void (tables[t] ?? []).filter((r) => r[k] === v).forEach((r) => Object.assign(r, patch)) }),
        eq: (k: string, v: unknown) => keep((r) => r[k] === v),
        neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
        lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
        gte: (k: string, v: string) => keep((r) => String(r[k]) >= v),
        order: () => q,
        limit: () => q,
        range: () => q,
        then: (ok: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
      });
      return q;
    },
  }),
}));

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const app = (id: string, runner_status: string, minutes: number, over: Row = {}): Row => ({ id, user_id: "u", status: "packet_approved", runner_mode: "cloud", runner_status, runner_updated_at: ago(minutes), ...over });

describe("applications nobody is working on", () => {
  beforeEach(() => {
    queued.length = 0;
    tables = { applications: [], jobs: [], ripcords: [], live_sessions: [] };
  });
  it("queues one left running for half an hour with no job", async () => {
    tables.applications = [app("left", "running", 45), app("busy", "running", 5), app("has-job", "running", 45), app("live", "running", 45), app("chrome", "running", 45, { runner_mode: "extension" }), app("ready", "ready", 12)];
    tables.jobs = [{ id: "j", agent: "runner", status: "queued", user_id: "u", payload: { applicationId: "has-job" } }];
    tables.live_sessions = [{ application_id: "live", status: "open", updated_at: ago(1) }];
    const { sweepOrphans } = await import("@/lib/requeue");
    expect(await sweepOrphans()).toBe(2);
    expect(queued.sort()).toEqual(["left", "ready"]);
    // stamped: the next minute's look doesn't queue it again
    expect(await sweepOrphans()).toBe(0);
  });
  it("leaves them alone while the applicant has the agents paused", async () => {
    tables.applications = [app("left", "running", 45)];
    tables.ripcords = [{ user_id: "u", scope_kind: "all", scope_value: null, active: true }];
    const { sweepOrphans } = await import("@/lib/requeue");
    expect(await sweepOrphans()).toBe(0);
  });
});
