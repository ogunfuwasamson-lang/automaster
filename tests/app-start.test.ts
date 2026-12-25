// getting into the phone apps: a code by email, the first call after signing in, a yes to AI, the phone's alert address,
// connecting Gmail, and the links that open the app. what's checked is mostly who may do what to whose things
import { existsSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let me: { id: string; email: string; created_at: string } | null = null;
let sent: { to: string; subject: string }[] = [];
let done: string[] = [];
const on = { mail: true, gmail: true, composio: false, connect: null as Error | null };

const table = (t: string, mine?: string) => {
  let patch: Row | null = null;
  let rows = [...(tables[t] ??= [])].filter((r) => !mine || r.user_id === mine);
  const q: Record<string, unknown> = {};
  const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
  const end = () => (patch && rows.forEach((r) => Object.assign(r, patch)), { data: rows, count: rows.length, error: null });
  const KEY: Record<string, string> = { app_installs: "install_id", app_activities: "push_token" };
  return Object.assign(q, {
    select: () => q,
    insert: (r: Row) => (tables[t].push({ id: `new${tables[t].length}`, ...r }), q),
    upsert: (r: Row) => {
      const had = tables[t].find((x) => x[KEY[t]] === r[KEY[t]]);
      if (had) Object.assign(had, r);
      else tables[t].push({ ...r });
      return q;
    },
    update: (p: Row) => ((patch = p), q),
    eq: (k: string, v: unknown) => keep((r) => r[k] === v),
    neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
    is: (k: string, v: unknown) => keep((r) => (r[k] ?? null) === v),
    in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
    maybeSingle: async () => ({ ...end(), data: rows[0] ?? null }),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(end()).then(ok),
  });
};

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => (me ? { user: me, sb: { from: (t: string) => table(t, me!.id) } } : null) }));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({ from: (t: string) => table(t), auth: { admin: { generateLink: async () => ({ data: { properties: { email_otp: "417203" } }, error: null }) } } }) }));
vi.mock("@/lib/caught", () => ({ caught: (_n: string, or: unknown) => () => or, noteFailure: async (n: string, e: unknown) => { if (typeof e === "string") return void done.push(`${n}: ${e.split("\n")[0]}`); throw e; } }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: { action: string }) => done.push(e.action) }));
vi.mock("@/lib/mailer", () => ({ systemMailReady: () => on.mail, sendSystem: async (m: { to: string; subject: string }) => void sent.push(m) }));
vi.mock("@/lib/phone", () => ({ bringToPhone: async (u: string) => (done.push(`forms to ${u}`), ["a1"]) }));
vi.mock("@/lib/referrals", () => ({ recordSignup: async (_u: string, _at: string, ref?: string) => void (ref && done.push(`invited by ${ref}`)) }));
vi.mock("@/lib/creators", () => ({ attributeSignup: async (_u: string, _at: string, c: string) => void done.push(`creator ${c}`) }));
vi.mock("@/lib/apple-account", () => ({ appleReady: () => true, keepAppleKey: async (_u: string, c: string) => done.push(`apple ${c}`) }));
vi.mock("@/lib/connected", () => ({ mailConnected: async (u: string, e: string) => void done.push(`mail ${u} ${e}`), calendarConnected: async () => 4 }));
vi.mock("@/lib/gcal", () => ({ gcalReady: () => true, calendarConnectUrl: async () => ({ ready: true, accountId: "cal-1" }), connectCalendar: async () => "ada@example.com" }));
vi.mock("@/lib/gmail", () => ({
  appUrl: () => "https://ivyward.test",
  gmailConfigured: () => on.gmail,
  composioMail: () => on.composio,
  authUrl: (state: string, back: string) => `https://accounts.google.example/?state=${encodeURIComponent(state)}&back=${back}`,
  composioConnectUrl: async () => ({ url: "https://composio.example/x", accountId: "ca-1" }),
  connect: async () => { if (on.connect) throw on.connect; return "ada@example.com"; },
  connectComposio: async () => { if (on.connect) throw on.connect; return "ada@example.com"; },
  dropComposio: async (a: string) => void done.push(`dropped ${a}`),
}));
const home = { agents: { count: 0, lines: [] as { title: string }[] } };
vi.mock("@/lib/app/home", () => ({ homeView: async () => ({ today: "2026-12-25", state: "new", lead: null, next: [], deadlines: [], counts: {}, move: null, agents: home.agents }) }));
vi.mock("@/lib/matches", () => ({
  instantMatches: async () => [
    { programId: "p1", program: "Energy Systems", degree: "MSc", deadline: { date: "2027-01-31" }, tuition: 21000, funding: "fully funded option", englishWaiver: true, awards: 2, rankingNote: "Top 50 for engineering" },
    { programId: "p2", program: "Fintech", degree: "", deadline: null, tuition: null, funding: null, englishWaiver: false, awards: 0, rankingNote: null },
  ],
}));

const ADA = "11111111-1111-4111-8111-111111111111", EVE = "99999999-9999-4999-8999-999999999999";
const PHONE = "33333333-3333-4333-8333-333333333333", OTHER = "44444444-4444-4444-8444-444444444444";
const APP = "22222222-2222-4222-8222-222222222222", HERS = "55555555-5555-4555-8555-555555555555";
const PUSH = "ab".repeat(32);
const send = async (path: string, body: unknown, method = "POST", ip = "1.2.3.4") => {
  const route = (await import(/* @vite-ignore */ join(__dirname, "../src/app/api", path, "route.ts"))) as Record<string, (r: NextRequest) => Promise<Response>>;
  const r = await route[method](new NextRequest(`https://ivyward.test/api/${path}`, { method, headers: { "x-real-ip": ip }, body: JSON.stringify(body) }));
  return { status: r.status, json: (await r.json()) as Row };
};

beforeEach(() => {
  process.env.TOKEN_ENCRYPTION_KEY ??= "0123456789abcdef".repeat(4); // only for these tests
  me = { id: ADA, email: "ada@example.com", created_at: new Date().toISOString() };
  tables = { profiles: [{ id: ADA, profile: {} }], app_installs: [], app_activities: [], applications: [{ id: APP, user_id: ADA, status: "preparing" }, { id: HERS, user_id: EVE, status: "preparing" }], programs: [] };
  sent = [];
  done = [];
  Object.assign(on, { mail: true, gmail: true, composio: false, connect: null });
  delete process.env.APP_REVIEW_EMAIL;
});

describe("a code by email", () => {
  it("goes to the address, and says how long it is", async () => {
    me = null; // nobody is signed in yet
    expect(await send("auth/email-code", { email: "Ada@Example.com" })).toEqual({ status: 200, json: { ok: true, digits: 6 } });
    expect(sent).toMatchObject([{ to: "ada@example.com", subject: "417203 is your Ivyward code" }]);
  });
  it("not over and over to the same inbox", async () => {
    for (let i = 0; i < 3; i++) expect((await send("auth/email-code", { email: "bello@example.com" }, "POST", `5.5.5.${i}`)).status).toBe(200);
    expect(await send("auth/email-code", { email: "BELLO@example.com" }, "POST", "5.5.5.9")).toMatchObject({ status: 429, json: { code: "rate" } });
    expect(sent).toHaveLength(3);
  });
  it("the store's reviewer signs in with a password, and nobody else hears that", async () => {
    process.env.APP_REVIEW_EMAIL = "Review@ivyward.test";
    expect((await send("auth/email-code", { email: "review@ivyward.test" })).json).toEqual({ ok: true, with: "password" });
    expect((await send("auth/email-code", { email: "someone@example.com" }, "POST", "6.6.6.6")).json).toEqual({ ok: true, digits: 6 });
    expect(sent).toHaveLength(1);
  });
  it("says so when mail is off, and turns away what isn't an address", async () => {
    on.mail = false;
    expect((await send("auth/email-code", { email: "c@example.com" }, "POST", "7.7.7.7")).status).toBe(503);
    expect((await send("auth/email-code", { email: "not an address" })).status).toBe(400);
  });
});

describe("the first call after signing in", () => {
  it("keeps the name Apple says only once, never over one they've given", async () => {
    tables.applications = []; // a new account
    const r = await send("app/v1/session", { name: "Ada Okafor", timezone: "Africa/Lagos", ref: "femi-22", creator: "studywithbola", appleCode: "c0de" });
    expect(r.json).toMatchObject({ user: { id: ADA, email: "ada@example.com", name: "Ada Okafor", firstName: "Ada" }, isNew: true, needsSetup: true, agreed: false });
    expect(tables.profiles[0]).toMatchObject({ full_name: "Ada Okafor", timezone: "Africa/Lagos" });
    expect(done).toEqual(["invited by femi-22", "creator studywithbola", "apple c0de"]);
    await send("app/v1/session", { name: "Someone Else", timezone: "Europe/Paris" });
    expect(tables.profiles[0]).toMatchObject({ full_name: "Ada Okafor", timezone: "Africa/Lagos" });
  });
  it("needs a session", async () => {
    me = null;
    expect((await send("app/v1/session", {})).status).toBe(401);
  });
  it("somebody already at work on the website opens on their work, whatever they skipped on the way", async () => {
    // a paper or an application is enough; the level and the regions are asked for when something needs them
    expect((await send("app/v1/session", {})).json).toMatchObject({ isNew: false, needsSetup: false });
    tables.applications = [];
    expect((await send("app/v1/session", {})).json).toMatchObject({ isNew: true, needsSetup: true });
    tables.documents = [{ id: "d1", user_id: EVE }];
    expect((await send("app/v1/session", {})).json).toMatchObject({ needsSetup: true }); // somebody else's paper
    tables.documents.push({ id: "d2", user_id: ADA });
    expect((await send("app/v1/session", {})).json).toMatchObject({ isNew: false, needsSetup: false });
    // or none of it, and set up the usual way
    tables.documents = [];
    tables.profiles[0].profile = { goals: { study_level: "masters" }, preferences: { regions: ["canada"] } };
    expect((await send("app/v1/session", {})).json).toMatchObject({ needsSetup: false });
  });
  it("a yes to AI is asked for once, and only a yes counts", async () => {
    expect((await send("app/v1/agree", { ai: false })).status).toBe(400);
    expect((await send("app/v1/agree", { ai: true })).json).toEqual({ ok: true });
    const at = tables.profiles[0].ai_agreed_at;
    expect(at).toBeTruthy();
    expect((await send("app/v1/session", {})).json).toMatchObject({ agreed: true });
    await send("app/v1/agree", { ai: true });
    expect(tables.profiles[0].ai_agreed_at).toBe(at); // the day they said it stays
  });
});

describe("the Home Screen widget", () => {
  it("says nobody's at work in a new account, instead of leaving it out", async () => {
    const { widgetView } = await import("@/lib/app/start");
    const w = async () => (await widgetView({ user: me } as never)).agents;
    home.agents = { count: 0, lines: [] };
    expect(await w()).toEqual({ count: 0, line: null });
    home.agents = { count: 1, lines: [{ title: "Reading 3 programmes" }] };
    expect(await w()).toEqual({ count: 1, line: { title: "Reading 3 programmes" } });
  });
});

describe("a fault on somebody's phone", () => {
  const fault = { app: "android", version: "1.0-beta", os: "15", phone: "Tecno CK6", kind: "crash", trace: "java.lang.IllegalStateException\n  androidx.compose.Foo.a(Foo.kt:1)\n  com.ivyward.app.features.home.HomeScreenKt.Home(HomeScreen.kt:41)" };
  it("is counted with where in our code it was, a few times a day at most", async () => {
    expect((await send("app/v1/faults", fault)).json).toEqual({ ok: true });
    expect(done).toEqual(["android app: crash at com.ivyward.app.features.home.HomeScreenKt.Home(HomeScreen.kt:41), Tecno CK6, android 15, app 1.0-beta"]);
    for (let i = 0; i < 11; i++) await send("app/v1/faults", { ...fault, kind: "stuck", trace: "" });
    expect((await send("app/v1/faults", fault)).status).toBe(429);
    expect((await send("app/v1/faults", { ...fault, kind: "something else" })).status).toBe(400);
    me = null;
    expect((await send("app/v1/faults", fault)).status).toBe(401);
  });
});

describe("their phone", () => {
  const phone = { install: PHONE, platform: "ios", version: "1.0", fillsForms: true, push: PUSH };
  it("is told about their things, and takes the forms that waited for a computer", async () => {
    expect((await send("app/v1/devices", phone)).json).toEqual({ ok: true, forms: ["a1"] });
    expect(tables.app_installs).toMatchObject([{ install_id: PHONE, user_id: ADA, push_token: PUSH, fills_forms: true, signed_out_at: null }]);
  });
  it("an alert address belongs to one phone and one person", async () => {
    tables.app_installs = [{ install_id: OTHER, user_id: EVE, push_token: PUSH }];
    await send("app/v1/devices", phone);
    expect(tables.app_installs[0].push_token).toBeNull();
    // the same phone, another account: nothing of Ada's goes there any more
    me = { id: EVE, email: "eve@example.com", created_at: "2026-01-01T00:00:00Z" };
    await send("app/v1/devices", phone);
    expect(tables.app_installs.filter((r) => r.user_id === ADA)).toEqual([]);
  });
  it("only they can sign it out", async () => {
    tables.app_installs = [{ install_id: OTHER, user_id: EVE, push_token: PUSH, signed_out_at: null }];
    await send("app/v1/devices", { install: OTHER }, "DELETE");
    expect(tables.app_installs[0]).toMatchObject({ push_token: PUSH, signed_out_at: null });
  });
  it("shows only their own applications on the Lock Screen, only on their own phone", async () => {
    tables.app_installs = [{ install_id: PHONE, user_id: ADA }, { install_id: OTHER, user_id: EVE }];
    const card = { install: PHONE, application: APP, token: PUSH, on: true };
    expect((await send("app/v1/activities", { ...card, application: HERS })).status).toBe(404);
    expect((await send("app/v1/activities", { ...card, install: OTHER })).status).toBe(404);
    expect(tables.app_activities).toEqual([]);
    expect((await send("app/v1/activities", card)).status).toBe(200);
    me = { ...me!, id: EVE };
    await send("app/v1/activities", { ...card, on: false });
    expect(tables.app_activities[0].ended_at).toBeNull(); // someone else can't end it
    me = { ...me!, id: ADA };
    await send("app/v1/activities", { ...card, on: false });
    expect(tables.app_activities[0].ended_at).toBeTruthy();
  });
});

describe("connecting Gmail from the app", () => {
  const verifier = "v".repeat(43);
  const start = async (what = "gmail") => {
    const { createHash } = await import("node:crypto");
    const r = await send("app/v1/connect", { what, challenge: createHash("sha256").update(verifier).digest("base64url") });
    return { ...r, trip: (r.json.trip as string) ?? new URL(r.json.url as string).searchParams.get("state")! };
  };
  it("works for whoever started it, with the secret their phone kept", async () => {
    const { trip } = await start();
    expect((await send("app/v1/connect/finish", { trip, verifier, code: "4/abc" })).json).toEqual({ ok: true, email: "ada@example.com" });
    expect(done).toContain(`mail ${ADA} ada@example.com`);
  });
  it("a stolen link back is worth nothing", async () => {
    const { trip } = await start();
    expect(await send("app/v1/connect/finish", { trip, verifier: "x".repeat(43), code: "4/abc" })).toMatchObject({ status: 410, json: { code: "expired" } });
    expect((await send("app/v1/connect/finish", { trip: "made-up", verifier, code: "4/abc" })).status).toBe(410);
    me = { ...me!, id: EVE };
    expect((await send("app/v1/connect/finish", { trip, verifier, code: "4/abc" })).status).toBe(410);
    expect(done).toEqual([]);
  });
  it("stops working after fifteen minutes", async () => {
    const { trip } = await start();
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ["Date"] });
    try {
      expect((await send("app/v1/connect/finish", { trip, verifier, code: "4/abc" })).status).toBe(410);
    } finally {
      vi.useRealTimers();
    }
  });
  it("says what to do when a box was left unticked, and starts clean", async () => {
    on.composio = true;
    on.connect = new Error("Insufficient Permission");
    const { trip, json } = await start();
    expect(json.url).toBe("https://composio.example/x");
    expect(await send("app/v1/connect/finish", { trip, verifier })).toMatchObject({ status: 403, json: { code: "scope" } });
    expect(done).toContain("dropped ca-1");
  });
  it("a calendar that's already connected needs no second sign-in", async () => {
    const { json, trip } = await start("calendar");
    expect(json.url).toBeUndefined();
    expect((await send("app/v1/connect/finish", { trip, verifier })).json).toEqual({ ok: true, dates: 4 });
  });
  it("isn't offered when it's switched off", async () => {
    on.gmail = false;
    expect((await send("app/v1/connect", { what: "gmail", challenge: "c".repeat(43) })).status).toBe(503);
  });
});

describe("the first minutes", () => {
  it("offers terms they can still aim for", async () => {
    const { termsAhead } = await import("@/lib/app/start");
    expect(termsAhead("2026-12-22")).toEqual(["Fall 2027", "Spring 2028", "Fall 2028"]);
    expect(termsAhead("2027-04-30")[0]).toBe("Fall 2027");
    expect(termsAhead("2027-05-01")[0]).toBe("Spring 2028");
  });
  it("first matches say only what the school's own pages said", async () => {
    tables.programs = [{ id: "p1", schools: { id: "s1", name: "Halden Technical University", city: "Halden", country: "Norway" } }];
    const { firstMatchesView } = await import("@/lib/app/start");
    const { items } = await firstMatchesView({ user: me, sb: { from: (t: string) => table(t, "nobody") } } as never);
    expect(items).toHaveLength(1); // no school on file, no card
    expect(items[0]).toMatchObject({ id: "p1", programme: "Energy Systems", tuition: 21000, deadline: { date: "2027-01-31" } });
    expect(items[0].points.map((p) => p.text)).toEqual(["Funding can cover all of it", "A letter works in place of an English test", "2 scholarships to go for"]);
  });
  it("a match they passed on isn't suggested again, and nothing already started is touched", async () => {
    const { passFirst } = await import("@/lib/app/start");
    tables.applications = [{ id: "a1", user_id: ADA, program_id: "p1", status: "preparing" }, { id: "a2", user_id: ADA, program_id: "p2", status: "shortlisted" }];
    await passFirst({ user: me } as never, { pass: ["p1", "p2", "p3"] });
    expect(tables.applications.map((a) => [a.program_id, a.status])).toEqual([["p1", "preparing"], ["p2", "dropped"], ["p3", "dropped"]]);
  });
});

describe("links that open the app", () => {
  it("are the applicant's own pages, all of them real, and none of the others", async () => {
    const { appLinks } = await import("@/lib/app-store");
    expect(appLinks("", "com.ivyward.app")).toBeNull(); // nothing to say before Apple's team is known
    const file = appLinks("TEAM123456", "com.ivyward.app")!;
    expect(file.webcredentials.apps).toEqual(["TEAM123456.com.ivyward.app"]);
    const paths = file.applinks.details[0].components.map((c) => c["/"]);
    for (const p of paths.filter((x) => !x.endsWith("*"))) expect(existsSync(join(__dirname, "../src/app/(app)", p, "page.tsx")), p).toBe(true);
    expect(paths.filter((p) => /^\/(admin|api|auth|login|s|p)(\/|$)|^\/\*?$/.test(p))).toEqual([]);
  });
});
