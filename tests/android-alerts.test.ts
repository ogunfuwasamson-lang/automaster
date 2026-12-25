/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";

// the minute-by-minute pass with an iPhone and an Android phone on one account, and a phone that asks for itself

vi.mock("server-only", () => ({}));
type Row = Record<string, any>;
const db = vi.hoisted(() => ({ rows: {} as Record<string, Row[]> }));
const out = vi.hoisted(() => ({ google: [] as Row[], apple: [] as Row[], gone: false }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: (name: string) => {
      let rows = (db.rows[name] ??= []);
      let patch: Row | null = null;
      const q: any = {
        select: () => q,
        eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
        in: (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
        is: (k: string, v: unknown) => ((rows = rows.filter((r) => (r[k] ?? null) === v)), q),
        not: (k: string) => ((rows = rows.filter((r) => r[k] != null)), q),
        gt: (k: string, v: string) => ((rows = rows.filter((r) => Date.parse(r[k]) > Date.parse(v))), q),
        gte: (k: string, v: string) => ((rows = rows.filter((r) => Date.parse(r[k]) >= Date.parse(v))), q),
        order: () => q,
        limit: () => q,
        update: (p: Row) => ((patch = p), q),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (f: (x: unknown) => unknown) => (patch && rows.forEach((r) => Object.assign(r, patch)), Promise.resolve({ data: rows, count: rows.length, error: null }).then(f)),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/app/shared", async (real) => ({ ...(await real<object>()), appsBehind: async () => new Map([["/applications/a1", "a1"]]) }));
vi.mock("@/lib/fcm", () => ({ fcmReady: () => true, sendFcm: async (p: Row) => (out.google.push(p), out.gone ? { ok: false, status: 404, gone: true } : { ok: true, status: 200, gone: false }) }));

const now = new Date("2026-12-22T12:00:00Z");
const ago = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
const notice = (o: Row) => ({ id: o.dedupe_key, user_id: "ada", kind: "info", title: "Halden replied", body: "They wrote to you.", href: "/applications/a1", urgent: false, created_at: ago(1), pushed_at: null, resolved_at: null, read_at: null, ...o });
const form = (o: Row = {}) => ({ id: "a1", status: "packet_approved", runner_status: "running", runner_note: null, runner_mode: "phone", runner_state: { formPages: ["1"], signedIn: true, stepOf: { at: 3, of: 6 } }, programs: { app_fee_usd: 0, schools: { id: "s1", name: "Halden University" } }, ...o });
const apns = { send: async (p: Row) => (out.apple.push(p), { ok: true, status: 200, gone: false }), close: () => {} } as any;

beforeEach(() => {
  process.env.APPLE_TEAM_ID = "TEAM";
  process.env.APPLE_PUSH_KEY_ID = "KEY";
  process.env.APPLE_PUSH_KEY = "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----";
  Object.assign(out, { google: [], apple: [], gone: false });
  db.rows = {
    notifications: [notice({ dedupe_key: "reply:1" })],
    app_installs: [
      { install_id: "i1", user_id: "ada", platform: "ios", push_token: "abc", push_env: "production" },
      { install_id: "i2", user_id: "ada", platform: "android", push_token: "x:APA91b", push_env: "production" },
    ],
    profiles: [{ id: "ada", timezone: "Africa/Lagos", push_prefs: null }],
    applications: [{ id: "a1", user_id: "ada", created_at: ago(9999), programs: { schools: { id: "s1", name: "Halden University" } } }],
    app_activities: [],
  };
});

describe("one alert, both phones", () => {
  it("goes through Apple to one and through Google to the other, once", async () => {
    const { pushDue } = await import("@/lib/push");
    expect(await pushDue(now, apns)).toBe(2);
    expect(out.apple[0]).toMatchObject({ to: "abc", type: "alert" });
    expect(out.google[0]).toMatchObject({ to: "x:APA91b", data: { what: "alert", title: "Halden replied", href: "/applications/a1", category: "OPEN", kind: "replies" } });
    expect(Object.values(out.google[0].data).every((v) => typeof v === "string")).toBe(true); // Google takes nothing else
    expect(out.google[0].data.look).toBeTruthy(); // the school's landmark
    expect(await pushDue(now, apns)).toBe(0);
  });
  it("forgets a phone Google says is gone", async () => {
    out.gone = true;
    await (await import("@/lib/push")).pushDue(now, apns);
    expect(db.rows.app_installs[1].push_token).toBeNull();
    expect(db.rows.app_installs[0].push_token).toBe("abc");
  });
  it("tells an Android phone how a form is getting on, only when it changes", async () => {
    const { pushActivities } = await import("@/lib/push");
    const card: Row = { push_token: "android:i2:a1", user_id: "ada", application_id: "a1", install_id: "i2", sent: null, created_at: ago(5), app_installs: db.rows.app_installs[1], applications: form() };
    db.rows.app_activities = [card];
    expect(await pushActivities(now, apns)).toBe(1);
    expect(out.google[0]).toMatchObject({ collapse: "form-a1", data: { what: "progress", application: "a1", state: "working", at: "3", of: "6", page: "Page 3 of 6", over: "" } });
    expect(await pushActivities(now, apns)).toBe(0);
    card.applications = form({ runner_status: "needs_you", runner_state: { reason: "question", signedIn: true } });
    await pushActivities(now, apns);
    expect(out.google[1]).toMatchObject({ urgent: true, data: { yours: "1", state: "yours" } });
    card.applications = form({ status: "submitted", runner_status: "submitted" });
    await pushActivities(now, apns);
    expect(out.google[2].data).toMatchObject({ over: "1", state: "sent" });
    expect(card.ended_at).toBeTruthy();
    expect(out.apple).toEqual([]);
  });
});

describe("a phone that asks for itself", () => {
  const ask = async (since: string, at = now) => (await import("@/lib/push")).waitingFor("ada", "i2", new Date(since), at);
  it("hears what's new since it last asked", async () => {
    const a = await ask(ago(15));
    expect(a.alerts.map((x) => x.title)).toEqual(["Halden replied"]);
    expect((await ask(a.until)).alerts).toEqual([]);
  });
  it("never hears old news, or what they've already read", async () => {
    db.rows.notifications = [notice({ dedupe_key: "reply:old", created_at: ago(20 * 60) }), notice({ dedupe_key: "reply:read", read_at: ago(1) })];
    expect((await ask(ago(48 * 60))).alerts).toEqual([]);
  });
  it("is left to sleep, and hears it all in the morning", async () => {
    const night = new Date("2026-12-22T23:30:00Z");
    db.rows.notifications = [notice({ dedupe_key: "reply:1", created_at: "2026-12-22T23:20:00Z" })];
    const a = await ask("2026-12-22T23:15:00Z", night);
    expect(a).toMatchObject({ alerts: [], until: "2026-12-22T23:15:00.000Z" });
    expect((await ask(a.until, new Date("2026-12-23T06:30:00Z"))).alerts).toHaveLength(1);
  });
  it("hears how its forms are getting on, and when one is over", async () => {
    const card: Row = { push_token: "android:i2:a1", user_id: "ada", application_id: "a1", install_id: "i2", applications: form() };
    db.rows.app_activities = [card];
    expect((await ask(ago(1))).live[0]).toMatchObject({ what: "progress", state: "working", page: "Page 3 of 6", over: "" });
    card.applications = form({ status: "submitted", runner_status: "submitted" });
    expect((await ask(ago(1))).live[0]).toMatchObject({ state: "sent", over: "1" });
    expect(card.ended_at).toBeTruthy();
  });
});
