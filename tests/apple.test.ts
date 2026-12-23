/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

// purchases, renewals and refunds from the App Store, and the notes we sign for Apple

vi.mock("server-only", () => ({}));
type Row = Record<string, any>;
const db = vi.hoisted(() => ({ store_purchases: [] as Row[], profiles: [] as Row[], rpc: [] as { name: string; args: Row }[], paid: new Set<string>() }));
vi.mock("@/lib/supabase/admin", () => {
  const from = (name: "store_purchases" | "profiles") => {
    let rows = db[name];
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
      is: (k: string, v: unknown) => ((rows = rows.filter((r) => (r[k] ?? null) === v)), q),
      not: (k: string) => ((rows = rows.filter((r) => r[k] != null)), q),
      gt: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      upsert: async (r: Row) => (db[name].some((x) => x.transaction_id === r.transaction_id) ? 0 : db[name].push({ ...r }), { error: null }),
      update: (p: Row) => {
        const hold: any = { eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), hold), is: (k: string, v: unknown) => ((rows = rows.filter((r) => (r[k] ?? null) === v)), hold), then: (f: (x: unknown) => unknown) => (rows.forEach((r) => Object.assign(r, p)), Promise.resolve({ error: null }).then(f)) };
        return hold;
      },
      then: (f: (x: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(f),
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
// Apple's marks, as they appear in a certificate
const marks = "[leaf]\nbasicConstraints=critical,CA:FALSE\n1.2.840.113635.100.6.11.1=DER:0500\n[mid]\nbasicConstraints=critical,CA:TRUE,pathlen:0\n1.2.840.113635.100.6.2.1=DER:0500\n[plain]\nbasicConstraints=critical,CA:FALSE\n[root]\nbasicConstraints=critical,CA:TRUE\n";
let dir = "";
const der = (n: string) => execFileSync("openssl", ["x509", "-in", join(dir, `${n}.pem`), "-outform", "der"]);
function cert(name: string, by: string | null, ext: string) {
  const f = (x: string) => join(dir, x);
  execFileSync("openssl", ["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", f(`${name}.key`)]);
  execFileSync("openssl", ["req", "-new", "-key", f(`${name}.key`), "-subj", `/CN=${name}`, "-out", f(`${name}.csr`)]);
  execFileSync("openssl", ["x509", "-req", "-in", f(`${name}.csr`), "-days", "30", "-extfile", f("ext.cnf"), "-extensions", ext, "-out", f(`${name}.pem`), ...(by ? ["-CA", f(`${by}.pem`), "-CAkey", f(`${by}.key`), "-CAcreateserial"] : ["-signkey", f(`${name}.key`)])], { stdio: "ignore" });
}
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url");
function note(body: Row, chain = ["leaf", "mid", "root"], key = chain[0]) {
  const head = `${b64({ alg: "ES256", x5c: chain.map((c) => der(c).toString("base64")) })}.${b64({ signedDate: Date.now(), ...body })}`;
  return `${head}.${sign("sha256", Buffer.from(head), { key: createPrivateKey(readFileSync(join(dir, `${key}.key`))), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
const bought = (o: Row = {}) => ({ bundleId: "com.ivyward.app", productId: "com.ivyward.app.credits.60", transactionId: "t1", originalTransactionId: "t1", appAccountToken: ADA, environment: "Production", purchaseDate: Date.now(), price: 9990, currency: "USD", ...o });
const month = (id: string, o: Row = {}): Row => bought({ productId: "com.ivyward.app.pro.monthly", transactionId: id, originalTransactionId: "s1", expiresDate: Date.now() + 30 * 86_400_000, price: 24990, ...o });

let keys: typeof import("@/lib/apple-keys");
let store: typeof import("@/lib/apple-store");
let roots: Buffer[];
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "apple-"));
  writeFileSync(join(dir, "ext.cnf"), marks);
  cert("root", null, "root");
  cert("mid", "root", "mid");
  cert("leaf", "mid", "leaf");
  cert("plain", "mid", "plain");
  cert("other", null, "root");
  roots = [der("root")];
  keys = await import("@/lib/apple-keys");
  store = await import("@/lib/apple-store");
});
beforeEach(() => {
  db.store_purchases = [];
  db.profiles = [{ id: ADA, email: "ada@example.com" }, { id: TUNDE, email: "tunde@example.com" }];
  db.rpc = [];
  db.paid = new Set();
});
const recorded = () => db.rpc.filter((r) => r.name === "record_payment").map((r) => r.args);

describe("a note from the App Store", () => {
  it("opens when Apple signed it", () => expect(keys.openStoreNote<Row>(note(bought()), roots).transactionId).toBe("t1"));
  it("is refused when anyone else did", () => {
    const good = note(bought());
    const [h, , s] = good.split(".");
    expect(() => keys.openStoreNote(`${h}.${b64({ ...bought({ appAccountToken: TUNDE }), signedDate: Date.now() })}.${s}`, roots)).toThrow(/changed after signing/);
    expect(() => keys.openStoreNote(good)).toThrow(/not Apple's root/); // the real root: ours isn't it
    expect(() => keys.openStoreNote(note(bought(), ["plain", "mid", "root"]), roots)).toThrow(/something else/);
    expect(() => keys.openStoreNote(note(bought(), ["leaf", "other", "root"]), roots)).toThrow(/authority/);
    expect(() => keys.openStoreNote(note(bought(), ["leaf", "mid", "root"], "plain"), roots)).toThrow(/changed after signing/);
    expect(() => keys.openStoreNote(note(bought({ signedDate: Date.now() + 86_400_000 })), roots)).toThrow(/future/);
    expect(() => keys.openStoreNote(note(bought({ signedDate: Date.parse("2020-01-01") })), roots)).toThrow(/out of date/);
    for (const junk of ["", "a.b", "a.b.c", `${b64({ alg: "none" })}.${b64({})}.`]) expect(() => keys.openStoreNote(junk, roots)).toThrow(keys.BadSignature);
  });
  it("carries Apple's own root, unchanged", () => expect(() => keys.openStoreNote(note(bought(), ["leaf", "mid", "root"]))).toThrow(/not Apple's root/));
});

describe("a purchase", () => {
  it("adds the credits once, and they don't expire", async () => {
    expect(await store.applyPurchase(bought() as any, ADA)).toEqual({ ok: true, state: "new", kind: "pack" });
    expect(await store.applyPurchase(bought() as any)).toEqual({ ok: true, state: "already", kind: "pack" });
    expect(recorded()[0]).toMatchObject({ ref: "apple:t1", uid: ADA, k: "pack", credits: 60, src: "pack", expires: null, amt: 9.99, cur: "USD" });
  });
  it("stays with the account that bought it", async () => {
    expect(await store.applyPurchase(bought() as any, TUNDE)).toMatchObject({ ok: false, code: "other_account" });
    expect(recorded()).toEqual([]);
  });
  it("made while testing gives nothing, except to the reviewers and staff", async () => {
    expect(await store.applyPurchase(bought({ environment: "Sandbox" }) as any, ADA)).toMatchObject({ ok: false, code: "test" });
    db.profiles[0].is_admin = true;
    expect(await store.applyPurchase(bought({ environment: "Sandbox" }) as any, ADA)).toMatchObject({ ok: true });
  });
  it("of something else is refused", async () => {
    expect(await store.applyPurchase(bought({ bundleId: "com.other.app" }) as any, ADA)).toMatchObject({ ok: false, code: "unknown" });
    expect(await store.applyPurchase(bought({ productId: "com.ivyward.app.credits.6000" }) as any, ADA)).toMatchObject({ ok: false, code: "unknown" });
  });
  it("Pro lasts its month and a few days, and each renewal brings the next", async () => {
    const m = month("s1");
    await store.applyPurchase(m as any, ADA);
    await store.applyPurchase(month("s2", { appAccountToken: undefined }) as any); // a renewal names nobody: the first purchase does
    const [a, b] = recorded();
    expect(a).toMatchObject({ k: "pro", credits: 160, src: "pro" });
    expect(Date.parse(a.pro_until)).toBe(m.expiresDate + 3 * 86_400_000);
    expect(b).toMatchObject({ ref: "apple:s2", k: "renewal", uid: ADA });
  });
  it("an old month, restored, gives nothing now", async () => {
    expect(await store.applyPurchase(month("s0", { expiresDate: Date.now() - 40 * 86_400_000 }) as any, ADA)).toEqual({ ok: true, state: "already", kind: "pro" });
    expect(recorded()).toEqual([]);
  });
});

describe("Apple's server", () => {
  const says = (type: string, t: Row, subtype?: string) => store.storeNotice(note({ notificationType: type, subtype, data: { bundleId: "com.ivyward.app", signedTransactionInfo: note(t) } }), roots);
  it("brings renewals and refunds", async () => {
    expect(await says("SUBSCRIBED", month("s1"))).toBe("new");
    expect(await says("DID_RENEW", month("s2"))).toBe("new");
    expect(await says("DID_RENEW", month("s2"))).toBe("already");
    expect(await says("REFUND", month("s2"))).toBe("refunded");
    expect(await says("REFUND", month("s2"))).toBe("already");
  });
  it("says when Pro won't renew", async () => {
    await says("SUBSCRIBED", month("s1"));
    expect(await says("DID_CHANGE_RENEWAL_STATUS", month("s1"), "AUTO_RENEW_DISABLED")).toBe("will end");
    expect(db.profiles[0].plan_cancelled_at).toBeTruthy();
    expect(await says("DID_CHANGE_RENEWAL_STATUS", month("s1"), "AUTO_RENEW_ENABLED")).toBe("renews");
    expect(db.profiles[0].plan_cancelled_at).toBeNull();
  });
  it("is the only one listened to", async () => {
    await expect(store.storeNotice(note({ notificationType: "SUBSCRIBED" }, ["leaf", "other", "other"]), roots)).rejects.toThrow(keys.BadSignature);
    expect(await store.storeNotice(note({ notificationType: "TEST" }), roots)).toBe("test");
    expect(await store.storeNotice(note({ notificationType: "SUBSCRIBED", data: { bundleId: "com.other.app", signedTransactionInfo: note(bought()) } }), roots)).toBe("ignored");
  });
});

it("signs its own notes to Apple", () => {
  const key = readFileSync(join(dir, "leaf.key"), "utf8");
  const [h, b, s] = keys.signNote({ iss: "TEAM", iat: 1 }, "KEY1", key).split(".");
  expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEY1", typ: "JWT" });
  expect(verify("sha256", Buffer.from(`${h}.${b}`), { key: createPublicKey(key), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))).toBe(true);
  expect(keys.pem("-----BEGIN X-----\\nabc\\n-----END X-----")).toContain("\nabc\n");
});
