// a university asks us to keep our agents off its site: LEFT_OUT_SITES, and what its applicants see instead
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, opened: [] as string[], told: [] as Record<string, unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.told.push(n), resolve: async () => {} }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "ada" } }) }));
vi.mock("@/lib/live", () => ({ runLiveSession: async (id: string) => void S.opened.push(id) }));
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (f: () => unknown) => void f() }));
vi.mock("@/agents/runner", () => ({ runner: { "runner.run": async (j: { user_id: string }) => (S.opened.push(j.user_id), { outcome: "opened" }) }, queueRunner: async () => {} }));

import { HANDLERS } from "@/agents/index";
import { POST as openLive } from "@/app/api/live/route";
import { actionFor } from "@/lib/app/applications";
import { leftOut } from "@/lib/left-out";
import { portalSentence, yourTurn } from "@/lib/portal-progress";
import { appWaiting } from "@/lib/waiting";
import { turnOf } from "@/lib/who-next";

const saved = process.env.LEFT_OUT_SITES;
afterEach(() => {
  if (saved === undefined) delete process.env.LEFT_OUT_SITES;
  else process.env.LEFT_OUT_SITES = saved;
});

describe("which sites are left out", () => {
  it("none, until somebody asks", () => {
    delete process.env.LEFT_OUT_SITES;
    expect(leftOut(["https://apply.example.edu/"])).toBe(false);
  });
  it("a university's address covers everything under it, and nothing that only looks like it", () => {
    process.env.LEFT_OUT_SITES = "www.example.edu, https://other.ac.uk/";
    expect(leftOut(["https://example.edu"])).toBe(true);
    expect(leftOut(["https://apply.grad.Example.edu/start?x=1"])).toBe(true);
    expect(leftOut([null, undefined, "https://admissions.other.ac.uk/form"])).toBe(true);
    expect(leftOut(["https://notexample.edu", "https://example.edu.evil.com", "https://ac.uk", "not an address"])).toBe(false);
  });
  it("on a system it shares with others, only its own part", () => {
    process.env.LEFT_OUT_SITES = "applyweb.com/example\nexample.myliaison.com";
    expect(leftOut(["https://applyweb.com/example/index.ftl"])).toBe(true);
    expect(leftOut(["https://applyweb.com/example"])).toBe(true);
    expect(leftOut(["https://applyweb.com/examples", "https://applyweb.com/"])).toBe(false);
    expect(leftOut(["https://example.myliaison.com/apply"])).toBe(true);
    expect(leftOut(["https://another.myliaison.com/apply"])).toBe(false);
  });
});

describe("an application to one", () => {
  beforeEach(() => {
    S.opened = [];
    S.told = [];
    S.db = memoryDb({
      profiles: [{ id: "ada", email: "ada@example.com" }],
      applications: [
        // its form is on a system it shares; its own site is what was given to us
        { id: "a1", user_id: "ada", status: "packet_approved", runner_status: "ready", portal_url: "https://applyweb.com/example", runner_state: { signedIn: true, wait: { until: null, why: "x" } }, programs: { url: "https://grad.example.edu/msc", schools: { name: "Example University", website: "example.edu" } } },
        { id: "a2", user_id: "ada", status: "packet_approved", runner_status: "ready", portal_url: "https://apply.open.edu", runner_state: {}, programs: { url: null, schools: { name: "Open University", website: "https://open.edu" } } },
      ],
    });
  });
  const job = (applicationId: string) => ({ id: "j", user_id: "ada", agent: "runner", task: "run", payload: { applicationId }, created_at: "" }) as never;

  it("isn't opened by an agent, and its applicant hears that it's theirs to send", async () => {
    process.env.LEFT_OUT_SITES = "example.edu";
    expect(await HANDLERS["runner.run"](job("a1"))).toMatchObject({ skipped: expect.stringContaining("no agents") });
    expect(await HANDLERS["runner.run"](job("a2"))).toEqual({ outcome: "opened" });
    expect(S.opened).toEqual(["ada"]);
    expect(S.db.tables.applications[0]).toMatchObject({ runner_status: "needs_you", runner_state: { signedIn: true, reason: "byhand", wait: null } });
    expect(S.told).toEqual([expect.objectContaining({ userId: "ada", key: "byhand:a1", title: "Fill in Example University's form yourself", email: true })]);
  });
  // a job can come round late. one already sent was marked as waiting for them, with an email to fill the form in
  it.each([["submitted", "submitted"], ["packet_approved", "idle"], ["withdrawn", "idle"]])("stays as it is once it's %s and %s, and nobody is told", async (status, runner_status) => {
    process.env.LEFT_OUT_SITES = "example.edu";
    Object.assign(S.db.tables.applications[0], { status, runner_status });
    const before = structuredClone(S.db.tables.applications[0]);
    expect(await HANDLERS["runner.run"](job("a1"))).toMatchObject({ skipped: expect.stringContaining("no agents") });
    expect(S.db.tables.applications[0]).toEqual(before);
    expect([S.opened, S.told]).toEqual([[], []]);
  });
  it("isn't opened in the live browser either", async () => {
    process.env.LEFT_OUT_SITES = "example.edu";
    const [a1, a2] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
    S.db.tables.applications.forEach((a, i) => (a.id = [a1, a2][i]));
    const press = (applicationId: string) => openLive(new Request("https://x/api/live", { method: "POST", body: JSON.stringify({ applicationId }) }) as never);
    const no = await press(a1);
    expect([no.status, await no.json()]).toEqual([409, { error: expect.stringContaining("without an agent") }]);
    expect([S.opened, S.db.tables.live_sessions ?? []]).toEqual([[], []]);
    expect((await press(a2)).status).toBe(200);
    expect(S.opened).toHaveLength(1);
  });
  it("is worded as theirs everywhere, with a way to the school's site", () => {
    const v = { status: "packet_approved", runnerStatus: "needs_you", reason: "byhand", note: "x", school: "Example" };
    expect(yourTurn(v)).toBe(true);
    expect(portalSentence(v)).toBe("Example asks applicants to fill in its form without an agent. Open its site, copy your answers across, then tell us it's sent.");
    expect(turnOf({ ...v, paused: false, essaysTotal: 1, essaysApproved: 1, essaysReady: 0, closed: false })).toEqual({ who: "you", text: "fill in this one yourself" });
    const a = { id: "a1", status: "packet_approved", reason: "byhand", who: "you" as const, ready: 0, left: 0, asked: 0, closed: false };
    expect(actionFor({ ...a, url: "https://apply.example.edu" })).toEqual({ label: "Open their site", href: "https://apply.example.edu" });
    expect(actionFor(a)).toEqual({ label: "Fill it in", href: "/applications/a1#portal" });
    expect(appWaiting({ id: "a1", school: "Example", status: "packet_approved", runnerStatus: "needs_you", reason: "byhand", note: "x", essaysTotal: 1, essaysApproved: 1, attested: true, questions: 0 } as never)).toMatchObject({ title: "Fill in Example's form yourself", urgent: true });
  });
});
