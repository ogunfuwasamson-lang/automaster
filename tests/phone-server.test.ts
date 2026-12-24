// the server's half of filling a form in on the applicant's own phone: who gets the form when a site turns the cloud
// away, one browser on it at a time, and a place that's kept when the phone goes quiet
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let told: { key: string; title: string; body: string }[] = [];
let queued: string[] = [];
let session: { user: string | null; down?: boolean } = { user: null };
const chrome = { online: false, paired: false };

vi.mock("server-only", () => ({}));
vi.mock("@/lib/events", () => ({ logEvent: async () => "" }));
vi.mock("@/lib/notify", () => ({ notify: async (n: { key: string; title: string; body: string }) => void told.push(n), resolve: async (_u: string, key: string) => void (told = told.filter((t) => t.key !== key)) }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: { payload: { applicationId: string } }) => void queued.push(j.payload.applicationId) }));
vi.mock("@/lib/kick", () => ({ kick: async () => undefined }));
vi.mock("@/lib/alerts", () => ({ alert: async () => true }));
vi.mock("@/lib/extension-paired", () => ({ extensionPaired: async () => chrome.paired }));
vi.mock("@/lib/school-memory", () => ({ applicationBrief: async () => "", learn: async () => undefined, knownRoute: async () => ({}), learnRoute: async () => undefined }));
vi.mock("@/lib/ai-health", () => ({ aiDown: async () => false, ensureAiWorks: async () => undefined, isOutage: () => false }));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/runner-after", async (real) => ({
  ...(await real<typeof import("@/lib/runner-after")>()),
  extensionOnline: async () => chrome.online,
  handOffToChrome: async (_u: string, id: string) => void Object.assign(tables.applications.find((a) => a.id === id)!, { runner_mode: "extension", runner_status: "ready" }),
}));
vi.mock("@/lib/runner", async (real) => ({
  ...(await real<typeof import("@/lib/runner")>()),
  loadApp: async (uid: string, id: string) => tables.applications.find((a) => a.id === id && a.user_id === uid) ?? null,
  loadSheet: async () => ({ school: "Halden Technical", program: "MSc", fields: { email: "ada@example.com" }, essays: [], files: [], missing: [] }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    auth: {
      getUser: async () => {
        if (session.down) return { data: { user: null }, error: Object.assign(new Error("fetch failed"), { name: "AuthRetryableFetchError", __isAuthError: true, status: 0 }) };
        return session.user ? { data: { user: { id: session.user } }, error: null } : { data: { user: null }, error: Object.assign(new Error("bad jwt"), { name: "AuthApiError", __isAuthError: true, status: 403 }) };
      },
    },
    from: (t: string) => {
      let patch: Row | null = null;
      let rows = [...(tables[t] ??= [])];
      const q: Record<string, unknown> = {};
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      const done = () => {
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return { data: rows, count: rows.length, error: null };
      };
      Object.assign(q, {
        select: () => q,
        insert: () => q,
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => keep((r) => r[k] === v),
        neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
        is: (k: string, v: unknown) => keep((r) => (r[k] ?? null) === v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
        lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
        gte: (k: string, v: string) => keep((r) => String(r[k]) >= v),
        ilike: (k: string, v: string) => keep((r) => String(r[k] ?? "").includes(v.replaceAll("%", ""))),
        contains: (k: string, v: Row) => keep((r) => Object.entries(v).every(([a, b]) => (r[k] as Row)?.[a] === b)),
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ ...done(), data: rows[0] ?? null }),
        single: async () => ({ ...done(), data: rows[0] ?? null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(done()).then(ok),
      });
      return q;
    },
  }),
}));

const ME = "11111111-1111-4111-8111-111111111111";
const APP = "22222222-2222-4222-8222-222222222222";
const JWT = "eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl";
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const app = (over: Row = {}): Row => ({
  id: APP, user_id: ME, status: "packet_approved", program_id: "p", portal_url: "https://apply.halden.example/start", runner_mode: "cloud", runner_status: "needs_you", runner_note: null, runner_state: {}, runner_updated_at: ago(60),
  programs: { name: "Energy Systems", degree: "MSc", url: null, school_id: "s", schools: { name: "Halden Technical" } }, ...over,
});
const install = (over: Row = {}): Row => ({ install_id: "i", user_id: ME, fills_forms: true, signed_out_at: null, last_seen_at: ago(5), ...over });
const now = () => tables.applications[0] as { runner_mode: string; runner_status: string; runner_note: string; runner_state: Row };
const call = async (body: Row, key = JWT) => {
  const { POST } = await import("@/app/api/runner/engine/route");
  const r = await POST(new NextRequest("https://ivyward.test/api/runner/engine", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ application: APP, ...body }) }));
  return { status: r.status, json: (await r.json()) as Row };
};

beforeEach(() => {
  tables = { applications: [app()], app_installs: [], jobs: [], runner_tokens: [], notifications: [] };
  told = [];
  queued = [];
  session = { user: ME };
  chrome.online = chrome.paired = false;
});

describe("who fills the form in when a site turns the cloud away", () => {
  const hand = async (state: Row = {}) => (await import("@/lib/phone")).handOff(ME, APP, state as never, "bot wall", "blocked");
  it("the phone, when the app is on it", async () => {
    tables.app_installs = [install()];
    expect(await hand()).toBe("moved_to_phone");
    expect(now()).toMatchObject({ runner_mode: "phone", runner_status: "needs_you", runner_state: { reason: "phone", phoneFor: "blocked" } });
    expect(told).toHaveLength(1);
    expect(told[0].body).toContain("You press Submit");
  });
  it("the phone by default, even with Chrome open on a computer", async () => {
    tables.app_installs = [install()];
    chrome.online = chrome.paired = true;
    expect(await hand()).toBe("moved_to_phone");
    expect(now().runner_mode).toBe("phone");
  });
  it("Chrome when they chose it for this form, or have no app", async () => {
    chrome.paired = true;
    expect(await hand()).toBe("moved_to_chrome");
    tables.applications = [app()];
    tables.app_installs = [install()];
    expect(await hand({ wantsChrome: true })).toBe("moved_to_chrome");
    chrome.paired = false; // they took Chrome off since
    expect(await hand({ wantsChrome: true })).toBe("moved_to_phone");
  });
  it("neither: it says so, and nothing moves", async () => {
    expect(await hand()).toBeNull();
    expect(now().runner_mode).toBe("cloud");
  });
  it("not a phone that signed out, was last used months ago, or that this site already turned away", async () => {
    tables.app_installs = [install({ signed_out_at: ago(9) })];
    expect(await hand()).toBeNull();
    tables.app_installs = [install({ last_seen_at: ago(60 * 24 * 60) })];
    expect(await hand()).toBeNull();
    tables.app_installs = [install()];
    expect(await hand({ phoneRefused: true })).toBeNull();
    chrome.paired = true;
    expect(await hand({ phoneRefused: true })).toBe("moved_to_chrome");
  });
});

describe("the app arrives on their phone", () => {
  const bring = async () => (await import("@/lib/phone")).bringToPhone(ME);
  it("forms waiting for a computer can be finished there", async () => {
    told = [{ key: "chrome:connect", title: "", body: "" }, { key: "connect-chrome", title: "", body: "" }, { key: "other", title: "", body: "" }];
    tables.applications = [
      app({ id: "a", runner_mode: "extension", runner_status: "ready", runner_state: { formPages: ["1"], storage_enc: "secret" } }),
      app({ id: "b", runner_state: { reason: "captcha" } }),
      app({ id: "c", runner_state: { reason: "question" } }), // not the site's doing
      app({ id: "d", runner_status: "running" }),
      app({ id: "e", runner_mode: "extension", runner_status: "ready", runner_state: { wantsChrome: true } }), // they sent it there
      app({ id: "f", runner_mode: "extension", runner_state: { phoneRefused: true } }),
      app({ id: "g", runner_mode: "extension", runner_status: "ready", user_id: "someone-else" }),
    ];
    expect(await bring()).toEqual(["a", "b"]);
    expect(tables.applications.map((a) => a.runner_mode)).toEqual(["phone", "phone", "cloud", "cloud", "extension", "extension", "extension"]);
    expect(tables.applications[0].runner_state).toMatchObject({ reason: "phone", phoneFor: "blocked", formPages: ["1"] });
    expect((tables.applications[0].runner_state as Row).storage_enc).toBeUndefined();
    expect(tables.applications[1].runner_state).toMatchObject({ reason: "phone", phoneFor: "captcha" });
    expect(told.map((t) => t.key)).toEqual(["other"]); // the asks for Chrome are gone, and nothing new shouts
    expect(await bring()).toEqual([]);
  });
});

describe("what we ask for when they have neither", () => {
  it("the app once it is in the App Store, and Chrome until then or when phones are turned away", async () => {
    const { appStoreUrl, ownDeviceAsk } = await import("@/lib/app-store");
    expect(ownDeviceAsk("Halden Technical", { id: APP })).toMatchObject({ action: "Add to Chrome", href: `/connect-chrome?then=${APP}` });
    vi.stubEnv("APP_STORE_URL", "https://apps.apple.com/app/ivyward/id1");
    const ask = ownDeviceAsk("Halden Technical", { id: APP });
    expect(ask).toMatchObject({ title: "Finish Halden Technical on your phone", action: "Get the app", href: `/get-app?then=${APP}` });
    expect(`${ask.title} ${ask.body} ${ask.note}`).not.toMatch(/chrome/i);
    expect(ownDeviceAsk("Halden Technical", { phoneRefused: true }).href).toBe("/connect-chrome");
    vi.stubEnv("APP_STORE_URL", "https://example.com/not-apple");
    expect(appStoreUrl()).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("one browser on a form at a time", () => {
  it("the phone takes it, and the cloud's queued run is dropped", async () => {
    tables.jobs = [{ id: "j", user_id: ME, agent: "runner", status: "queued", payload: { applicationId: APP } }];
    told = [{ key: `phone:${APP}`, title: "", body: "" }];
    const r = await call({ op: "start", claim: true, on: "phone" });
    expect(r.json).toMatchObject({ url: "https://apply.halden.example/start", school: "Halden Technical", accountEmail: "ada@example.com", backToCloud: false });
    expect(now()).toMatchObject({ runner_mode: "phone", runner_status: "running", runner_note: "working on your phone" });
    expect(tables.jobs[0].status).toBe("cancelled");
    expect(told).toHaveLength(0);
  });
  it("not while the cloud is in the middle of it", async () => {
    tables.applications = [app({ runner_status: "running", runner_updated_at: ago(1) })];
    expect(String((await call({ op: "start", claim: true, on: "phone" })).json.stop)).toMatch(/right now/);
    expect(now().runner_mode).toBe("cloud");
    // a cloud run that went quiet doesn't hold it
    tables.applications = [app({ runner_status: "running", runner_updated_at: ago(20) })];
    expect((await call({ op: "start", claim: true, on: "phone" })).json.stop).toBeUndefined();
  });
  it("the cloud's cookies never reach the phone", async () => {
    tables.applications = [app({ runner_state: { storage_enc: "secret", last_url: "https://apply.halden.example/page/3", formPages: ["a"] } })];
    const r = await call({ op: "start", claim: true, on: "phone" });
    expect(r.json.url).toBe("https://apply.halden.example/page/3");
    expect(JSON.stringify(r.json)).not.toContain("secret");
  });
  it("only for the applicant's own form, signed and signed in", async () => {
    session = { user: "someone-else" };
    expect((await call({ op: "start", claim: true, on: "phone" })).status).toBe(404);
    session = { user: null };
    expect((await call({ op: "start", claim: true, on: "phone" })).status).toBe(401);
    session = { user: ME };
    tables.applications = [app({ status: "ready_for_review" })];
    expect(String((await call({ op: "start", claim: true, on: "phone" })).json.stop)).toMatch(/isn't approved/);
  });
  it("whether a page is the school's own: another school's counts, a look-alike never does", async () => {
    tables.app_installs = [install()];
    (tables.applications[0].programs as { schools: Row }).schools.website = "halden.example";
    tables.schools = [{ website: "https://rivenhall.example" }];
    const ours = async (url: string) => (await call({ op: "school_site", url })).json.ours;
    expect(await ours("https://forms.halden.example/apply/2")).toBe(true);
    expect(await ours("https://www.rivenhall.example/joint-programme")).toBe(true);
    expect(await ours("https://halden.example.evil.com/apply")).toBe(false);
    expect(await ours("https://halden-example.com/apply")).toBe(false);
    expect(await ours("https://someone.github.io/halden.example")).toBe(false);
    expect(await ours("not an address")).toBe(false);
  });
  it("a sign-in service that doesn't answer isn't the applicant signing out", async () => {
    session = { user: null, down: true };
    await expect(call({ op: "progress", note: "x" })).rejects.toThrow(/sign-in check unavailable/);
  });
});

describe("giving the form back to the cloud", () => {
  it("after the one step it couldn't take, once", async () => {
    tables.applications = [app({ runner_mode: "phone", runner_status: "running", runner_updated_at: ago(0), runner_state: { phoneFor: "account" } })];
    const r = await call({ op: "to_cloud", state: { signedIn: true }, url: "https://apply.halden.example/home" });
    expect(r.json.ok).toBe(true);
    expect(now()).toMatchObject({ runner_mode: "cloud", runner_status: "ready", runner_state: { phoneBack: true, last_url: "https://apply.halden.example/home" } });
    expect(queued).toEqual([APP]);
    Object.assign(tables.applications[0], { runner_mode: "phone", runner_status: "running" });
    expect((await call({ op: "to_cloud", state: {} })).json.ok).toBe(false);
  });
  it("never a site that refuses the cloud altogether", async () => {
    tables.applications = [app({ runner_mode: "phone", runner_status: "running", runner_updated_at: ago(0), runner_state: { phoneFor: "blocked" } })];
    expect((await call({ op: "to_cloud", state: {} })).json.ok).toBe(false);
    expect(now().runner_mode).toBe("phone");
    expect(queued).toEqual([]);
  });
});

describe("how a run on the phone ends", () => {
  const running = (state: Row = {}) => (tables.applications = [app({ runner_mode: "phone", runner_status: "running", runner_updated_at: ago(0), runner_state: state })]);
  it("says what to do in the app, not in Chrome", async () => {
    running();
    const r = await call({ op: "finish", state: {}, url: "https://apply.halden.example/check", outcome: { kind: "needs_you", reason: "captcha", note: "bot check: open the live view and tick it" } });
    expect(String(r.json.note)).toMatch(/in the app/);
    expect(now().runner_note).not.toMatch(/Chrome|live view|portal/);
    expect(now()).toMatchObject({ runner_mode: "phone", runner_status: "needs_you", runner_state: { reason: "captcha", last_url: "https://apply.halden.example/check" } });
  });
  it("a site that turns phones away too goes to Chrome, or asks for it, and never back to the phone", async () => {
    running();
    await call({ op: "finish", state: {}, outcome: { kind: "needs_you", reason: "blocked", note: "403" } });
    expect(now()).toMatchObject({ runner_mode: "extension", runner_status: "needs_you", runner_state: { phoneRefused: true } });
    expect(now().runner_note).toMatch(/Add Ivyward to Chrome/);
    running();
    chrome.paired = true;
    await call({ op: "finish", state: {}, outcome: { kind: "needs_you", reason: "blocked", note: "403" } });
    expect(now()).toMatchObject({ runner_mode: "extension", runner_status: "ready" });
  });
  it("keeps the place when the phone goes quiet", async () => {
    running({ last_url: "https://apply.halden.example/page/4", formPages: ["a", "b"] });
    const { sweepPhones } = await import("@/lib/phone");
    expect(await sweepPhones()).toBe(0);
    tables.applications[0].runner_updated_at = ago(11);
    expect(await sweepPhones()).toBe(1);
    expect(now()).toMatchObject({ runner_mode: "phone", runner_status: "needs_you", runner_state: { reason: "phone", last_url: "https://apply.halden.example/page/4" } });
    expect(told[0].title).toBe("Carry on with Halden Technical's form");
    expect(await sweepPhones()).toBe(0);
  });
});

describe("a phone's session", () => {
  it("is a Supabase session, never one of the extension's keys", async () => {
    const { bearerOf } = await import("@/lib/bearer");
    const h = (v?: string) => new Headers(v ? { authorization: v } : {});
    expect(bearerOf(h(`Bearer ${JWT}`))).toBe(JWT);
    expect(bearerOf(h(`bearer ${JWT}`))).toBe(JWT);
    for (const v of [undefined, "Bearer amr_abcdefghijklmnopqrstuvwx", "Basic abc", `Bearer ${JWT}.extra`, `Bearer a.b.${"c".repeat(9000)}`]) expect(bearerOf(h(v))).toBeNull();
  });
});
