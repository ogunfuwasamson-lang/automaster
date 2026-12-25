/* eslint-disable @typescript-eslint/no-explicit-any */
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// purchases, renewals and refunds from Google Play, and what we send to Android phones. Google is a stand-in here: it
// answers what each test tells it to, and keeps what it was asked

vi.mock("server-only", () => ({}));
type Row = Record<string, any>;
const db = vi.hoisted(() => ({ store_purchases: [] as Row[], profiles: [] as Row[], rpc: [] as { name: string; args: Row }[], paid: new Set<string>(), wrong: "" }));
vi.mock("@/lib/supabase/admin", () => {
  const from = (name: "store_purchases" | "profiles") => {
    let rows = db[name];
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
      is: (k: string, v: unknown) => ((rows = rows.filter((r) => (r[k] ?? null) === v)), q),
      not: (k: string) => ((rows = rows.filter((r) => r[k] != null)), q),
      gt: (k: string, v: string) => ((rows = rows.filter((r) => String(r[k]) > v)), q),
      limit: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      upsert: async (r: Row) => (db[name].some((x) => x.transaction_id === r.transaction_id) ? 0 : db[name].push({ ...r }), { error: null }),
      update: (p: Row) => {
        const hold: any = { eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), hold), is: () => hold, then: (f: (x: unknown) => unknown) => (rows.forEach((r) => Object.assign(r, p)), Promise.resolve({ error: null }).then(f)) };
        return hold;
      },
      then: (f: (x: unknown) => unknown) => Promise.resolve(db.wrong ? { data: null, error: { message: db.wrong } } : { data: rows, error: null }).then(f),
    };
    return q;
  };
  return {
    admin: () => ({
      from,
      rpc: async (name: string, args: Row) => {
        db.rpc.push({ name, args });
        if (name === "record_payment") return { data: db.paid.has(args.ref) ? "already" : (db.paid.add(args.ref), "new"), error: null };
        if (name === "store_refund") {
          const p = db.store_purchases.find((x) => x.transaction_id === args.txn && !x.refunded_at);
          if (p) p.refunded_at = "now";
          return { data: !!p, error: null };
        }
        return { data: 0, error: null };
      },
    }),
  };
});
vi.mock("@/lib/events", () => ({ logEvent: async () => "" }));
vi.mock("@/lib/notify", () => ({ notify: async () => {}, resolve: async () => {} }));
vi.mock("@/lib/caught", () => ({ noteFailure: async () => {}, caught: (_: string, f: unknown) => () => f, counted: (_: string, f: unknown) => () => f }));
vi.mock("@/lib/credit", () => ({ releaseHeld: async () => {} }));
vi.mock("@/lib/free-tier", () => ({ unlockAgents: async () => true }));

const ADA = "11111111-1111-4111-8111-111111111111";
const TUNDE = "22222222-2222-4222-8222-222222222222";
const PACK = "com.ivyward.app.credits.60";
const PRO = "com.ivyward.app.pro.monthly";
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const line = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64");

const google = { items: {} as Row, subs: {} as Row, orders: {} as Row, asked: [] as { url: string; body: any; auth: string | null }[], down: false, fcm: null as null | { status: number; body: Row } };
const answer = (status: number, body: Row = {}) => new Response(JSON.stringify(body), { status });
beforeAll(() => {
  process.env.GOOGLE_APP_ACCOUNT = line({ client_email: "ivyward@example.iam.gserviceaccount.com", private_key: pair.privateKey.export({ type: "pkcs8", format: "pem" }), project_id: "ivyward-test" });
  process.env.FIREBASE_APP = line({ project_info: { project_id: "ivyward-test", project_number: "42" }, client: [{ client_info: { mobilesdk_app_id: "1:9:android:0", android_client_info: { package_name: "com.other" } }, api_key: [{ current_key: "no" }] }, { client_info: { mobilesdk_app_id: "1:42:android:1", android_client_info: { package_name: "com.ivyward.app" } }, api_key: [{ current_key: "app-key" }] }] });
  vi.stubGlobal("fetch", async (u: string | URL, o: RequestInit = {}) => {
    const url = String(u);
    const body = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : o.body ? JSON.parse(String(o.body)) : null;
    google.asked.push({ url, body, auth: new Headers(o.headers).get("authorization") });
    if (url.startsWith("https://oauth2.googleapis.com/")) return answer(200, { access_token: `pass-${google.asked.length}`, expires_in: 3600 });
    if (url.startsWith("https://fcm.")) return google.fcm ? answer(google.fcm.status, google.fcm.body) : answer(200, { name: "m1" });
    if (google.down) return answer(503);
    const at = decodeURIComponent(url.split("/applications/com.ivyward.app/")[1] ?? "");
    if (/:(consume|acknowledge|cancel)$/.test(at)) return new Response("", { status: 200 });
    const found = at.startsWith("orders/") ? google.orders[at.slice(7)] : at.includes("subscriptionsv2") ? google.subs[at.split("/tokens/")[1]] : google.items[at.split("/tokens/")[1]];
    return found ? answer(200, found) : answer(404);
  });
});
beforeEach(() => {
  db.store_purchases = [];
  db.profiles = [{ id: ADA, email: "ada@example.com" }, { id: TUNDE, email: "tunde@example.com" }];
  db.rpc = [];
  db.paid = new Set();
  Object.assign(google, { items: {}, subs: {}, orders: {}, asked: [], down: false, fcm: null });
});
const recorded = () => db.rpc.filter((r) => r.name === "record_payment").map((r) => r.args);
const did = (what: string) => google.asked.filter((a) => a.url.endsWith(`:${what}`)).length;
const store = () => import("@/lib/google-store");
const item = (o: Row = {}) => ({ purchaseState: 0, consumptionState: 0, orderId: "GPA.1", purchaseTimeMillis: String(Date.now()), obfuscatedExternalAccountId: ADA, ...o });
const sub = (o: Row = {}, l: Row = {}) => ({ subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING", startTime: new Date().toISOString(), externalAccountIdentifiers: { obfuscatedExternalAccountId: ADA }, lineItems: [{ productId: PRO, expiryTime: new Date(Date.now() + 30 * 86_400_000).toISOString(), latestSuccessfulOrderId: "GPA.7", autoRenewingPlan: { autoRenewEnabled: true }, ...l }], ...o });
const nudge = (o: Row) => line({ version: "1.0", packageName: "com.ivyward.app", eventTimeMillis: "1", ...o });

describe("a purchase from Google Play", () => {
  it("adds the credits once, and tells Google it's delivered", async () => {
    google.items.tok = item();
    google.orders["GPA.1"] = { state: "PROCESSED", total: { currencyCode: "NGN", units: "14999", nanos: 500_000_000 } };
    const { applyGoogle } = await store();
    expect(await applyGoogle({ product: PACK, token: "tok" }, ADA)).toEqual({ ok: true, state: "new", kind: "pack" });
    expect(did("consume")).toBe(1);
    google.items.tok = item({ consumptionState: 1 });
    expect(await applyGoogle({ product: PACK, token: "tok" })).toEqual({ ok: true, state: "already", kind: "pack" });
    expect(did("consume")).toBe(1);
    expect(recorded()[0]).toMatchObject({ ref: "google:GPA.1", uid: ADA, k: "pack", credits: 60, src: "pack", expires: null, amt: 14999.5, cur: "NGN" });
    expect(db.store_purchases[0]).toMatchObject({ store: "google", transaction_id: "GPA.1", user_id: ADA });
  });
  it("counts even when Google won't say what was paid", async () => {
    google.items.tok = item();
    expect(await (await store()).applyGoogle({ product: PACK, token: "tok" }, ADA)).toMatchObject({ ok: true });
    expect(recorded()[0]).toMatchObject({ credits: 60, amt: null, cur: null });
  });
  it("gives nothing for a token Google doesn't know, or one that isn't paid yet", async () => {
    const { applyGoogle } = await store();
    expect(await applyGoogle({ product: PACK, token: "made-up" }, ADA)).toMatchObject({ ok: false, code: "unknown" });
    google.items.slow = item({ purchaseState: 2 });
    expect(await applyGoogle({ product: PACK, token: "slow" }, ADA)).toMatchObject({ ok: false, code: "waiting" });
    expect(await applyGoogle({ product: "com.ivyward.app.credits.6000", token: "slow" }, ADA)).toMatchObject({ ok: false, code: "unknown" });
    expect(recorded()).toEqual([]);
    expect(did("consume")).toBe(0);
  });
  it("stays with the account that bought it", async () => {
    google.items.tok = item();
    expect(await (await store()).applyGoogle({ product: PACK, token: "tok" }, TUNDE)).toMatchObject({ ok: false, code: "other_account" });
    expect(recorded()).toEqual([]);
  });
  it("made with a test card gives nothing, except to staff and the stores' reviewers", async () => {
    google.items.tok = item({ purchaseType: 0 });
    const { applyGoogle } = await store();
    expect(await applyGoogle({ product: PACK, token: "tok" }, ADA)).toMatchObject({ ok: false, code: "test" });
    db.profiles[0].is_admin = true;
    expect(await applyGoogle({ product: PACK, token: "tok" }, ADA)).toMatchObject({ ok: true });
  });
  it("comes back later when Google isn't answering", async () => {
    google.down = true;
    const { applyGoogle, GoogleAway } = await store();
    await expect(applyGoogle({ product: PACK, token: "tok" }, ADA)).rejects.toThrow(GoogleAway);
  });
  it("Pro lasts its month and a few days, and each renewal brings the next", async () => {
    google.subs.s1 = sub();
    const { applyGoogle } = await store();
    expect(await applyGoogle({ product: PRO, token: "s1" }, ADA)).toEqual({ ok: true, state: "new", kind: "pro" });
    expect(did("acknowledge")).toBe(1);
    google.subs.s1 = sub({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED", externalAccountIdentifiers: undefined }, { latestSuccessfulOrderId: "GPA.7..0" });
    expect(await applyGoogle({ product: PRO, token: "s1" })).toMatchObject({ ok: true, state: "new" }); // it names nobody: the first payment does
    const [a, b] = recorded();
    expect(a).toMatchObject({ ref: "google:GPA.7", k: "pro", credits: 160, src: "pro", uid: ADA });
    expect(Math.round((Date.parse(a.pro_until) - Date.now()) / 86_400_000)).toBe(33);
    expect(b).toMatchObject({ ref: "google:GPA.7..0", k: "renewal", uid: ADA });
    google.subs.s1 = sub({ subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD" }, { latestSuccessfulOrderId: "GPA.7..1" });
    expect(await applyGoogle({ product: PRO, token: "s1" }, ADA)).toMatchObject({ ok: false });
  });
});

describe("what Google Play tells us", () => {
  const says = async (o: Row) => (await store()).googleNotice(nudge(o));
  it("is only a reason to ask Google", async () => {
    google.items.tok = item();
    expect(await says({ oneTimeProductNotification: { notificationType: 1, purchaseToken: "tok", sku: PACK } })).toBe("new");
    expect(await says({ oneTimeProductNotification: { notificationType: 1, purchaseToken: "invented", sku: PACK } })).toBe("unknown");
    expect(await says({ testNotification: { version: "1.0" } })).toBe("test");
    expect(await says({ packageName: "com.other.app", testNotification: {} })).toBe("ignored");
    expect(await (await store()).googleNotice("not even base64 {")).toBe("ignored");
    expect(recorded()).toHaveLength(1);
  });
  it("a refund takes the credits back once, and only if Google says so itself", async () => {
    google.items.tok = item();
    await says({ oneTimeProductNotification: { notificationType: 1, purchaseToken: "tok", sku: PACK } });
    const voided = { voidedPurchaseNotification: { purchaseToken: "tok", orderId: "GPA.1", productType: 2 } };
    google.orders["GPA.1"] = { state: "PROCESSED" };
    expect(await says(voided)).toBe("ignored");
    google.orders["GPA.1"] = { state: "REFUNDED" };
    expect(await says(voided)).toBe("refunded");
    expect(await says(voided)).toBe("already");
  });
  it("says when Pro won't renew, and when it will again", async () => {
    google.subs.s1 = sub();
    expect(await says({ subscriptionNotification: { notificationType: 4, purchaseToken: "s1" } })).toBe("new");
    google.subs.s1 = sub({ subscriptionState: "SUBSCRIPTION_STATE_CANCELED" }, { autoRenewingPlan: { autoRenewEnabled: false } });
    expect(await says({ subscriptionNotification: { notificationType: 3, purchaseToken: "s1" } })).toBe("will end");
    expect(db.profiles[0].plan_cancelled_at).toBeTruthy();
    google.subs.s1 = sub();
    await says({ subscriptionNotification: { notificationType: 7, purchaseToken: "s1" } });
    expect(db.profiles[0].plan_cancelled_at).toBeNull();
    google.subs.s1 = sub({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED" });
    expect(await says({ subscriptionNotification: { notificationType: 13, purchaseToken: "s1" } })).toBe("ended");
  });
  it("comes again when Google couldn't be asked", async () => {
    google.down = true;
    await expect(says({ subscriptionNotification: { notificationType: 2, purchaseToken: "s1" } })).rejects.toThrow();
  });
});

it("stops a subscription before its account is deleted", async () => {
  google.subs.s1 = sub();
  const { applyGoogle, cancelGooglePro } = await store();
  await applyGoogle({ product: PRO, token: "s1" }, ADA);
  expect(await cancelGooglePro(TUNDE)).toBe(0);
  expect(await cancelGooglePro(ADA)).toBe(1);
  expect(google.asked.find((a) => a.url.endsWith(":cancel"))).toMatchObject({ url: expect.stringContaining("/purchases/subscriptionsv2/tokens/s1:cancel"), body: { cancellationContext: { cancellationType: "USER_REQUESTED_STOP_RENEWALS" } } });
  google.subs.s1 = sub({ subscriptionState: "SUBSCRIPTION_STATE_CANCELED" }, { autoRenewingPlan: { autoRenewEnabled: false } });
  expect(await cancelGooglePro(ADA)).toBe(0);
  google.down = true;
  await expect(cancelGooglePro(ADA)).rejects.toThrow(); // then nothing is deleted
  google.down = false;
  // not knowing isn't the same as there being none
  db.wrong = "connection reset";
  await expect(cancelGooglePro(ADA)).rejects.toThrow(/connection reset/);
  // but before the apps' tables are there, nobody can have bought anything
  db.wrong = "Could not find the table 'public.store_purchases' in the schema cache";
  expect(await cancelGooglePro(ADA)).toBe(0);
  db.wrong = "";
});

describe("our pass for Google", () => {
  it("is signed with our key, and used again until it runs out", async () => {
    const { googlePass } = await import("@/lib/google-keys");
    const now = Date.now() + 86_400_000;
    const first = await googlePass("scope-a", now);
    expect(await googlePass("scope-a", now + 50 * 60_000)).toBe(first);
    expect(await googlePass("scope-a", now + 56 * 60_000)).not.toBe(first);
    const jwt = google.asked[0].body.assertion as string;
    const [h, b, s] = jwt.split(".");
    expect(verify("sha256", Buffer.from(`${h}.${b}`), createPublicKey(pair.publicKey.export({ type: "spki", format: "pem" })), Buffer.from(s, "base64url"))).toBe(true);
    expect(JSON.parse(Buffer.from(b, "base64url").toString())).toMatchObject({ iss: "ivyward@example.iam.gserviceaccount.com", scope: "scope-a", aud: "https://oauth2.googleapis.com/token" });
  });
});

describe("an alert for an Android phone", () => {
  const send = async (o: Row = {}) => (await import("@/lib/fcm")).sendFcm({ to: "phone:1", data: { what: "alert", title: "Halden replied" }, urgent: true, ...o });
  it("carries only words, for the app to draw", async () => {
    expect(await send()).toEqual({ ok: true, status: 200, gone: false });
    const m = google.asked.find((a) => a.url === "https://fcm.googleapis.com/v1/projects/ivyward-test/messages:send")!;
    expect(m.body).toEqual({ message: { token: "phone:1", data: { what: "alert", title: "Halden replied" }, android: { priority: "HIGH", ttl: "43200s" } } });
    expect(m.auth).toMatch(/^Bearer pass-/);
  });
  it("notices a phone that's gone, and waits out a busy minute", async () => {
    google.fcm = { status: 404, body: { error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } } };
    expect(await send()).toMatchObject({ ok: false, gone: true });
    google.fcm = { status: 400, body: { error: { status: "INVALID_ARGUMENT", details: [{ fieldViolations: [{ field: "message.token" }] }] } } };
    expect(await send()).toMatchObject({ ok: false, gone: true });
    google.fcm = { status: 429, body: { error: { status: "RESOURCE_EXHAUSTED", details: [{ errorCode: "QUOTA_EXCEEDED" }] } } };
    expect(await send()).toMatchObject({ ok: false, status: 0, gone: false }); // tried again next minute
  });
  it("is told how to reach it by the server, from the right app's settings", async () => {
    const { reach } = await import("@/lib/google-keys");
    expect(reach()).toEqual({ project: "ivyward-test", sender: "42", app: "1:42:android:1", key: "app-key" });
  });
});
