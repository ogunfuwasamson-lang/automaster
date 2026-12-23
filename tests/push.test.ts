/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type Http2Server } from "node:http2";
import { generateKeyPairSync } from "node:crypto";
import { alertsFor, categoryOf, kindOf, pushPrefs, quietNow, type Notice } from "@/lib/push-rules";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({}) }));

const n = (o: Partial<Notice>): Notice => ({ id: o.dedupe_key ?? "x", user_id: "u", kind: "info", title: "Title", body: null, href: null, dedupe_key: "x:1", urgent: false, created_at: "", ...o });

describe("what goes to a phone", () => {
  it("sorts our notices the way people think of them", () => {
    expect(kindOf(n({ dedupe_key: "sign:1" }))).toBe("yours");
    expect(kindOf(n({ dedupe_key: "submitted:1" }))).toBe("sent");
    expect(kindOf(n({ dedupe_key: "reply:1" }))).toBe("replies");
    expect(kindOf(n({ dedupe_key: "deadline:1" }))).toBe("deadlines");
    expect(kindOf(n({ dedupe_key: "something-new:1", kind: "shortlist" }))).toBe("matches");
  });
  it("never sends anything about paying us, whatever they've switched on", () => {
    const all = pushPrefs({ kinds: { news: true } });
    for (const k of ["paynudge:1", "payreq:1", "pack:offer", "pack:empty", "unlock:1", "creator:1", "referral:1", "group:1"]) {
      const out = alertsFor([n({ dedupe_key: k })], all);
      expect(out.send, k).toEqual([]);
      expect(out.drop, k).toEqual([k]);
    }
  });
  it("keeps to what they switched off", () => {
    const p = pushPrefs({ kinds: { matches: false } });
    expect(alertsFor([n({ dedupe_key: "shortlist:1" }), n({ dedupe_key: "reply:1" })], p).send.map((a) => a.kind)).toEqual(["replies"]);
  });
  it("puts a crowd into one alert, the pressing thing first", () => {
    const { send } = alertsFor([n({ dedupe_key: "reply:1", title: "Halden replied" }), n({ dedupe_key: "submitted:2", title: "Corran has your application" }), n({ dedupe_key: "sign:3", title: "Sign Kingsbridge", urgent: true })], pushPrefs(null));
    expect(send).toHaveLength(1);
    expect(send[0].title).toBe("3 updates from your agents");
    expect(send[0].body.startsWith("Sign Kingsbridge")).toBe(true);
    expect(send[0].ids).toHaveLength(3);
  });
  it("gives each alert the right buttons", () => {
    expect(categoryOf(n({ dedupe_key: "sign:1" }))).toBe("SIGN");
    expect(categoryOf(n({ dedupe_key: "answer:1" }))).toBe("ANSWER");
    expect(categoryOf(n({ dedupe_key: "draft:1" }))).toBe("DRAFT");
    expect(categoryOf(n({ dedupe_key: "submitted:1" }))).toBe("OPEN");
  });
  it("lets them sleep, in their own time zone", () => {
    const p = pushPrefs(null);
    const at = (iso: string, tz: string) => quietNow(p, tz, new Date(iso));
    expect(at("2026-12-22T23:30:00Z", "Africa/Lagos")).toBe(true);
    expect(at("2026-12-22T06:30:00Z", "Africa/Lagos")).toBe(false);
    expect(at("2026-12-22T06:30:00Z", "America/Toronto")).toBe(true);
    expect(quietNow(pushPrefs({ quiet: null }), "Africa/Lagos", new Date("2026-12-22T23:30:00Z"))).toBe(false);
    expect(pushPrefs({ quiet: [25, 3] }).quiet).toEqual([22, 7]);
  });
  it("news stays off until they ask", () => expect(pushPrefs({}).kinds.news).toBe(false));
});

describe("the line to Apple", () => {
  let server: Http2Server;
  let port = 0;
  const got: { path: string; head: Record<string, unknown>; body: any }[] = [];
  beforeAll(async () => {
    process.env.APPLE_TEAM_ID = "TEAM";
    process.env.APPLE_PUSH_KEY_ID = "KEY";
    process.env.APPLE_PUSH_KEY = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    server = createServer();
    server.on("stream", (s, h) => {
      let t = "";
      s.on("data", (d) => (t += d));
      s.on("end", () => {
        got.push({ path: String(h[":path"]), head: h, body: JSON.parse(t) });
        const gone = String(h[":path"]).endsWith("dead");
        s.respond({ ":status": gone ? 410 : 200 });
        s.end(gone ? JSON.stringify({ reason: "Unregistered" }) : "");
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => void server.close());
  it("sends an alert, and notices a phone that's gone", async () => {
    const { Apns } = await import("@/lib/push");
    const host = `http://127.0.0.1:${port}`;
    const a = new Apns({ production: host, sandbox: host });
    const [ok, gone] = await Promise.all([a.send({ env: "production", to: "abc", body: { aps: {} }, type: "alert", urgent: true, collapse: "sign:1" }), a.send({ env: "production", to: "dead", body: { aps: {} }, type: "liveactivity", urgent: false })]);
    a.close();
    expect(ok).toMatchObject({ ok: true, status: 200, gone: false });
    expect(gone).toMatchObject({ ok: false, status: 410, gone: true, reason: "Unregistered" });
    const alert = got.find((g) => g.path === "/3/device/abc")!;
    expect(alert.head).toMatchObject({ "apns-topic": "com.ivyward.app", "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": "sign:1" });
    expect(String(alert.head.authorization)).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(got.find((g) => g.path.endsWith("dead"))!.head["apns-topic"]).toBe("com.ivyward.app.push-type.liveactivity");
  });
  it("says where a form is, for the Lock Screen", async () => {
    const { liveOf } = await import("@/lib/push");
    const app = (o: object) => ({ id: "a", status: "packet_approved", runner_status: "running", runner_note: null, runner_mode: "cloud", runner_state: { formPages: ["1"], signedIn: true, stepOf: { at: 4, of: 7 } }, programs: { app_fee_usd: 90, schools: { name: "Rivenhall University" } }, ...o }) as never;
    expect(liveOf(app({}))).toMatchObject({ state: "working", at: 4, of: 7, page: "Page 4 of 7" });
    expect(liveOf(app({ runner_status: "needs_you", runner_state: { reason: "question", signedIn: true } })).state).toBe("yours");
    expect(liveOf(app({ status: "submitted", runner_status: "submitted" })).state).toBe("sent");
  });
});
