// the account on a school's site that the applicant makes themselves, while their essays are being written: when it's asked,
// what they're given to make it with, and what the agents do with it. the applicants and schools here are made up
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

type Db = ReturnType<typeof memoryDb>;
const S = vi.hoisted(() => ({ db: null as unknown as { from: unknown; tables: Record<string, Record<string, unknown>[]>; auth?: unknown }, me: "ada" as string | null, jobs: [] as { task: string; payload: Record<string, unknown>; idempotencyKey?: string }[], log: [] as { action: string; context?: Record<string, unknown> }[], queued: [] as string[], known: [] as string[], pages: {} as Record<string, { verdict: string; ok?: boolean; join?: boolean; platform?: string | null }>, walk: null as unknown, signUp: null as string | null, asked: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => (S.me ? { user: { id: S.me } } : null) }));
vi.mock("@/lib/crypto", () => ({ encrypt: (s: string) => `enc:${s}`, decrypt: (s: string) => s.slice(4), firstKeyHash: () => "abcdefghijklmnop", openJson: () => null }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: { action: string }) => void S.log.push(e), recordOutcome: async () => {} }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: (typeof S.jobs)[number]) => void S.jobs.push(j), otherRunActive: async () => false, otherRunOnPortal: async () => false }));
vi.mock("@/lib/alerts", () => ({ alert: async () => true }));
vi.mock("@/lib/notify", () => ({ notify: async () => {}, resolve: async () => {} }));
vi.mock("@/lib/kick", () => ({ kick: async () => {} }));
vi.mock("@/lib/kept-away", () => ({ keptAway: async (uid: string) => (uid === "reviewer" ? { reason: "test", note: "" } : null), keepAway: async () => {} }));
vi.mock("@/lib/school-memory", async (real) => ({ ...(await real<object>()), recall: async () => [], learn: async () => {}, knownApplyUrls: async () => S.known }));
vi.mock("@/lib/apply-crawl", () => ({ checkPortal: async (u: string) => ({ ok: false, platform: null, ...(S.pages[u] ?? { verdict: "info" }) }), crawlForApply: async () => S.walk, fetchPage: async () => S.signUp }));
vi.mock("@/lib/research", () => ({ research: async () => ((S.asked += 1), { text: "", sources: [] }) }));
vi.mock("@/lib/llm", async (real) => ({ ...(await real<object>()), runStructured: async () => ((S.asked += 1), { output: {} }) }));
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (f: () => unknown) => void f() }));

import { NextRequest } from "next/server";
import { runner } from "@/agents/runner";
import { POST } from "@/app/api/applications/[id]/account/route";
import { planFor } from "@/lib/app-plan";
import { doorOf, joins, siteName } from "@/lib/open-door";
import { fitsPolicy } from "@/lib/password-policy";
import { accountMade, askForAccount, findForms, showAccount } from "@/lib/school-account";
import { homeTurns } from "@/lib/waiting";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const FORM = "https://apply.harbourview.example/apply/";
const found = (url = FORM, o: Record<string, unknown> = {}) => ({ portal: { ok: true, join: true, url, platform: "slate", ...o } });
const row = (id: string, o: Record<string, unknown> = {}) => ({ id, user_id: "ada", status: "preparing", target_deadline: day(20), portal_url: null, runner_status: "idle", runner_mode: "cloud", runner_state: {}, packet_approved_at: null, program_id: `p-${id}`, artifacts: [], programs: { name: "MSc Hydrology", degree: "MSc", url: "https://www.harbourview.example/hydrology", school_id: "s1", schools: { name: "Harbourview University" } }, ...o });
const app = (id: string) => S.db.tables.applications.find((a) => a.id === id)! as unknown as { status: string; portal_url: string | null; runner_status: string; runner_note: string | null; runner_state: Record<string, unknown> & { portal?: Record<string, unknown> } };
const start = (apps: Record<string, unknown>[]) => {
  const db = memoryDb({ applications: apps, profiles: [{ id: "ada", email: "ada@example.com", portal_details: {} }, { id: "bola", email: "bola@example.com", portal_details: {} }], mail_accounts: [], portal_accounts: [], jobs: [], events: [], ripcords: [], school_knowledge: [] }) as Db;
  S.db = { ...db, auth: { admin: { getUserById: async () => ({ data: { user: null } }) } } };
};

beforeEach(() => {
  Object.assign(S, { me: "ada", jobs: [], log: [], queued: [], known: [], pages: {}, walk: null, signUp: null, asked: 0 });
  start([row("a1", { runner_state: found(), portal_url: FORM })]);
});

describe("when the account is theirs to make", () => {
  const door = (o: Partial<Parameters<typeof doorOf>[0]> = {}) => doorOf({ status: "preparing", school: "Harbourview", st: found(), ...o });
  it("as soon as the form is found, and until there is an account", () => {
    expect(door()).toEqual({ host: "apply.harbourview.example", site: "Harbourview", url: "https://apply.harbourview.example/account/register?r=https%3A%2F%2Fapply.harbourview.example%2Fapply%2F", confirm: "code" });
    expect(door({ status: "packet_approved" })).not.toBeNull();
    for (const st of [{}, { portal: { ok: false, url: FORM, join: true } }, found(FORM, { join: false }), { ...found(), accountAt: 5 }, { ...found(), signedIn: true }, { ...found(), formPages: ["a"] }]) expect(door({ st })).toBeNull();
    expect(door({ closed: true })).toBeNull();
    expect(door({ award: true })).toBeNull();
    for (const status of ["shortlisted", "submitted", "admitted"]) expect(door({ status })).toBeNull();
  });
  it("names the system when one account there serves every school, and skips a form that takes none", () => {
    expect(siteName("https://www.ucas.com/apply", "Harbourview", "ucas")).toBe("UCAS");
    expect(siteName("https://gradcas2027.cas.myliaison.com/applicant", "Harbourview")).toBe("GradCAS");
    expect(siteName(FORM, "Harbourview", "slate")).toBe("Harbourview");
    expect(door({ st: found("https://opintopolku.fi/hakemus/1", { platform: "studyinfo" }) })).toBeNull();
    // a college's or a course's own page on a shared site leads to the one front door there
    expect(door({ st: found("https://www.commonapp.org/explore/harbourview-college", { platform: null }) })).toMatchObject({ site: "Common App", url: "https://apply.commonapp.org/createaccount" });
    expect(door({ st: found("https://www.ucas.com/explore/courses/harbourview-hydrology", { platform: "ucas" }) })).toMatchObject({ site: "UCAS", url: expect.stringMatching(/^https:\/\/accounts\.ucas\.com\/account\/login/) });
  });
  it("isn't sent to a sign-in box for the school's own students", () => {
    expect(joins("https://www.harbourview.example/en/user/login", "Welcome. Username Password Log in", "signin")).toBe(false);
    expect(joins("https://www.harbourview.example/apply/login", "Log in, or create an account", "signin")).toBe(true);
    expect(joins("https://evision.harbourview.example/urd/sits.urd/run/siw_lgn", "Username Password", "signin")).toBe(true);
    expect(joins("https://www.harbourview.example/how-to-apply", "Create an account first", "info")).toBe(false);
  });
  it("is on Home after what only they can do first, three at most, and in the steps without holding them up", () => {
    const at = (id: string, o: object = {}) => ({ id, school: `School ${id}`, status: "preparing", runnerStatus: "idle", reason: null, note: null, essaysTotal: 0, essaysApproved: 0, attested: false, door: `School ${id}`, ...o });
    const items = homeTurns([at("1"), at("2", { essaysTotal: 2, essaysReady: 2 }), at("3"), at("4"), at("5")]);
    expect(items.map((i) => i.key)).toEqual(["door:1", "draft:2", "door:3", "door:4"]);
    expect(items[0]).toMatchObject({ title: "Make your School 1 account", href: "/applications/1#account" });
    const base = { status: "preparing", essaysTotal: 2, essaysApproved: 0, essaysWorking: true, attested: false, runnerStatus: "idle", runnerNote: null, openQuestions: 0, fee: null, waiver: null, deadline: null };
    const states = (o: object) => Object.fromEntries(planFor({ ...base, ...o }).map((s) => [s.key, `${s.state} ${s.who}`]));
    expect(states({ account: "open" })).toMatchObject({ account: "next you", write: "now agents" });
    expect(states({ account: "made" })).toMatchObject({ account: "done you", write: "now agents" });
    // signed: now it is what everything waits for
    expect(states({ account: "open", status: "packet_approved", attested: true, essaysApproved: 2, essaysWorking: false, runnerStatus: "needs_you" })).toMatchObject({ account: "now you", submit: "next agents" });
  });
});

describe("making it", () => {
  const post = (id: string, body: object) => POST(new NextRequest(`https://ivyward.test/api/applications/${id}/account`, { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  it("gives the same email and password each time, and another when the site refuses it", async () => {
    start([row("a1", { runner_state: found(FORM, { rules: { min: 10, max: 14, symbols: "none" } }), portal_url: FORM })]);
    const first = await (await post("a1", { action: "show" })).json();
    expect(first).toMatchObject({ email: "ada@example.com", host: "apply.harbourview.example", have: false });
    expect(fitsPolicy(first.password, { min: 10, max: 14, symbols: "none" })).toBe(true); // what their sign-up page says
    expect((await (await post("a1", { action: "show" })).json()).password).toBe(first.password);
    const other = (await (await post("a1", { action: "another" })).json()).password;
    expect(other).not.toBe(first.password);
    expect(other).toMatch(/^[A-Za-z0-9]{12,14}$/);
    expect(S.db.tables.portal_accounts).toHaveLength(1);
    expect(JSON.stringify(S.log)).not.toContain(first.password);
  });
  it("uses the email they gave for forms, then the inbox the agents read", async () => {
    S.db.tables.profiles[0].portal_details = { email: "ada.forms@example.com" };
    expect((await showAccount("ada", "a1"))!.email).toBe("ada.forms@example.com");
    start([row("a1", { runner_state: found(), portal_url: FORM })]);
    S.db.tables.mail_accounts.push({ user_id: "ada", email: "ada.mail@example.com", status: "active" });
    expect((await showAccount("ada", "a1"))!.email).toBe("ada.mail@example.com");
  });
  it("is made once for a site: the agents sign in, and never press Create account there", async () => {
    start([row("a1", { runner_state: found(), portal_url: FORM }), row("a2", { runner_state: found(), portal_url: FORM }), row("a3", { runner_state: found("https://apply.eastgate.example/apply/"), portal_url: "https://apply.eastgate.example/apply/" })]);
    await showAccount("ada", "a1");
    expect((await post("a1", { action: "made" })).status).toBe(200);
    for (const id of ["a1", "a2"]) expect(app(id).runner_state).toMatchObject({ accountBy: "them", triedCreate: true, accountAt: expect.any(Number) });
    expect(app("a3").runner_state.accountAt).toBeUndefined();
    expect(S.jobs).toEqual([]); // not signed: nothing to run yet
  });
  it("keeps a password of their own, and sets a signed application going", async () => {
    start([row("a1", { status: "packet_approved", packet_approved_at: "2027-01-01", runner_status: "needs_you", runner_state: { ...found(), reason: "account" }, portal_url: FORM })]);
    expect((await post("a1", { action: "own", login: "ada.o", password: "mine-1" })).status).toBe(200);
    expect(S.db.tables.portal_accounts[0]).toMatchObject({ login_email: "ada.o", password_enc: "enc:mine-1", portal_host: "apply.harbourview.example" });
    expect(app("a1")).toMatchObject({ runner_status: "ready", runner_note: "signing in with the account you made" });
    expect(app("a1").runner_state.accountBy).toBe("them");
    expect(S.jobs.map((j) => j.task)).toEqual(["run"]);
  });
  it("is theirs alone, and only once the form is found", async () => {
    S.me = "bola";
    expect((await post("a1", { action: "show" })).status).toBe(404);
    expect((await post("a1", { action: "made" })).status).toBe(404);
    S.me = null;
    expect((await post("a1", { action: "show" })).status).toBe(401);
    S.me = "ada";
    start([row("a1")]);
    expect((await post("a1", { action: "show" })).status).toBe(404);
    expect((await post("a1", { action: "own", login: "", password: "x" })).status).toBe(400);
  });
});

describe("signed, with no account there yet", () => {
  const signed = (o: Record<string, unknown> = {}, st: object = {}) => row("a1", { status: "packet_approved", packet_approved_at: "2027-01-01", runner_status: "ready", runner_state: { ...found(), ...st }, portal_url: FORM, ...o });
  it("waits for them before a browser opens there", async () => {
    start([signed()]);
    expect(await askForAccount("ada", "a1")).toBe(true);
    expect(app("a1")).toMatchObject({ runner_status: "needs_you", runner_state: { reason: "account" } });
    expect(app("a1").runner_note).toMatch(/^make your account on Harbourview University's site/);
    expect(S.db.tables.portal_accounts).toHaveLength(1); // the password is ready to show
    expect(await askForAccount("ada", "a1")).toBe(true); // asked once: it goes on waiting
    expect(S.log.filter((e) => e.action === "runner.needs_you")).toHaveLength(1);
  });
  it("isn't asked when they have one, when a run is under way, or on their own device", async () => {
    for (const a of [signed({}, { accountAt: 1 }), signed({}, { totalSteps: 12 }), signed({ runner_mode: "phone" }), signed({ runner_status: "idle" }), signed({ status: "submitted" })]) {
      start([a]);
      expect(await askForAccount("ada", "a1")).toBe(false);
    }
    start([signed()]);
    S.db.tables.portal_accounts.push({ id: "l1", user_id: "ada", application_id: null, portal_host: "apply.harbourview.example", login_email: "ada@example.com", password_enc: "enc:x", status: "verified", created_at: "2026-12-01" });
    expect(await askForAccount("ada", "a1")).toBe(false);
  });
});

describe("finding the form while the essays are written", () => {
  const look = (id = "a1") => runner["runner.find_form"]({ id: "j1", user_id: "ada", agent: "runner", task: "find_form", payload: { applicationId: id }, attempts: 1, max_attempts: 3 });
  it("looks once for each application, the nearest closing date first, and never asks a model", async () => {
    start([row("far", { target_deadline: day(40) }), row("near", { target_deadline: day(6) }), row("done", { runner_state: found() }), row("award", { programs: { ...row("x").programs, degree: "Scholarship" } }), row("store", { user_id: "reviewer", target_deadline: day(5) }), row("sent", { status: "submitted" })]);
    await findForms();
    expect(S.jobs.map((j) => [j.task, j.payload.applicationId, j.idempotencyKey])).toEqual([["find_form", "near", "find_form:near"], ["find_form", "far", "find_form:far"]]);
    expect(app("store").runner_state.portal).toMatchObject({ ok: false }); // doesn't come up again
  });
  it("keeps what it finds by walking the school's pages, with the password rules of its sign-up page", async () => {
    start([row("a1")]);
    S.walk = { portal: FORM, best: { text: "Apply now" }, verdict: "platform", platform: "slate", join: true };
    S.signUp = "<p>Your password must be 10 to 14 characters, letters and numbers only.</p>";
    await look();
    expect(app("a1").portal_url).toBe(FORM);
    expect(app("a1").runner_state.portal).toMatchObject({ ok: true, join: true, rules: { min: 10, max: 14, symbols: "none" } });
    expect(S.asked).toBe(0);
  });
  it("trusts a checked link the school's site won't show our server, and marks a school where nothing was found", async () => {
    start([row("a1")]);
    S.known = [FORM];
    S.pages[FORM] = { verdict: "unknown" };
    await look();
    expect(app("a1").runner_state.portal).toMatchObject({ ok: true, join: true, url: FORM });
    start([row("a1")]);
    S.known = [];
    expect(await look()).toEqual({ found: false });
    expect(app("a1")).toMatchObject({ portal_url: null, runner_state: { portal: { ok: false } } });
    expect(S.asked).toBe(0);
  });
  it("doesn't send a hydrologist to the MBA's form", async () => {
    start([row("a1")]);
    S.known = ["https://harbourview.my.site.com/mba"];
    S.pages[S.known[0]] = { ok: true, verdict: "platform", platform: "salesforce", join: true };
    expect(await look()).toEqual({ found: false });
    S.db.tables.applications[0].programs = { ...row("x").programs, name: "MBA, Full-time", degree: "MBA" };
    S.db.tables.applications[0].runner_state = {};
    await look();
    expect(app("a1").runner_state.portal).toMatchObject({ url: "https://harbourview.my.site.com/mba" });
  });
  it("knows an account they have there already, and asks for one on an application that's signed and waiting", async () => {
    S.walk = { portal: FORM, best: null, verdict: "platform", platform: "slate", join: true };
    start([row("a1"), row("old", { status: "submitted", portal_url: FORM, runner_state: { ...found(), accountAt: 7 } })]);
    await look();
    expect(app("a1").runner_state.accountAt).toEqual(expect.any(Number));
    start([row("a1", { status: "packet_approved", packet_approved_at: "2027-01-01", runner_status: "ready" })]);
    await look();
    expect(app("a1")).toMatchObject({ runner_status: "needs_you", runner_state: { reason: "account" } });
  });
  it("says so to the one who pressed I've made it without opening the password", async () => {
    expect(await accountMade("ada", "a1")).toEqual({ ok: true, go: [] });
    expect(S.db.tables.portal_accounts).toHaveLength(1);
  });
});
