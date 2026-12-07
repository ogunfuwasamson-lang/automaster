import { afterEach, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { currentPrefix, decrypt, encrypt, firstKeyHash, keyedHash, keyedHashes, keyState, kidOf, openJson } from "@/lib/crypto";
import { securityAnswers } from "@/lib/vault";
import { unsubscribeUrl, validUnsubscribe } from "@/lib/broadcast";
import { rekeySummary, type RekeyStatus } from "@/lib/rekey";

// review S8: a key for each job, blobs that name their key, and a way to change the key
const A = "a".repeat(64);
const B = "b".repeat(64);
const set = (key: string, old?: string, v2?: boolean) => {
  process.env.TOKEN_ENCRYPTION_KEY = key;
  if (old) process.env.TOKEN_ENCRYPTION_KEY_OLD = old;
  else delete process.env.TOKEN_ENCRYPTION_KEY_OLD;
  if (v2) process.env.TOKEN_ENCRYPTION_V2 = "on";
  else delete process.env.TOKEN_ENCRYPTION_V2;
};
const tokenOf = (url: string) => new URL(url).searchParams.get("t") ?? "";

describe("encryption keys", () => {
  afterEach(() => set(A));
  it("writes v1 until v2 is turned on, and reads both", () => {
    set(A);
    const v1 = encrypt("refresh-token");
    expect(v1.startsWith("v1.")).toBe(true);
    expect(currentPrefix()).toBeNull();
    set(A, undefined, true);
    const v2 = encrypt("refresh-token");
    expect(v2.startsWith(`v2.${kidOf(Buffer.from(A, "hex"))}.`)).toBe(true);
    expect(currentPrefix()).toBe(`v2.${kidOf(Buffer.from(A, "hex"))}.`);
    expect(decrypt(v1)).toBe("refresh-token");
    expect(decrypt(v2)).toBe("refresh-token");
    set(A);
    expect(decrypt(v2)).toBe("refresh-token"); // turning v2 off again still reads what it wrote
  });
  it("opens what either key made while a key is being changed, and nothing once the old one is gone", () => {
    set(A, undefined, true);
    const madeWithA = encrypt("password");
    set(A);
    const v1WithA = encrypt("password");
    set(B, A, true);
    expect(keyState()).toEqual({ v2: true, oldKey: true });
    expect(decrypt(madeWithA)).toBe("password");
    expect(decrypt(v1WithA)).toBe("password");
    const madeWithB = encrypt("password");
    expect(madeWithB.startsWith(`v2.${kidOf(Buffer.from(B, "hex"))}.`)).toBe(true);
    set(B, undefined, true);
    expect(() => decrypt(madeWithA)).toThrow(/key that isn't set/);
    expect(() => decrypt(v1WithA)).toThrow();
    expect(decrypt(madeWithB)).toBe("password");
    expect(openJson<{ cookies: unknown[] }>(madeWithA)).toBeNull(); // a browser session made with the old key is dropped
    expect(openJson(null)).toBeNull();
    expect(() => decrypt("v3.x.y.z")).toThrow(/unknown token format/);
  });
  it("keeps the hashes v1 gave until v2, then a key of their own", () => {
    set(A);
    const v1 = createHmac("sha256", Buffer.from(A, "hex")).update("news:u1").digest("base64url");
    expect(keyedHash("news:u1")).toBe(v1);
    set(A, undefined, true);
    expect(keyedHash("news:u1", "links")).not.toBe(v1);
    expect(keyedHashes("news:u1", "links")).toContain(keyedHash("news:u1", "links"));
  });
});

describe("what must never change", () => {
  afterEach(() => set(A));
  it("security answers stay the same with v2 on and while the key changes", () => {
    set(A);
    const before = securityAnswers("apply.ox.ac.uk", "ada@example.com");
    expect(firstKeyHash("x")).toBe(createHmac("sha256", Buffer.from(A, "hex")).update("x").digest("base64url"));
    set(A, undefined, true);
    expect(securityAnswers("apply.ox.ac.uk", "ada@example.com")).toEqual(before);
    set(B, A, true);
    expect(securityAnswers("apply.ox.ac.uk", "ada@example.com")).toEqual(before);
  });
  it("unsubscribe links in emails already sent keep working", () => {
    set(A);
    const sent = tokenOf(unsubscribeUrl("u1"));
    set(A, undefined, true);
    const newer = tokenOf(unsubscribeUrl("u1"));
    expect(newer).not.toBe(sent);
    expect(validUnsubscribe("u1", sent)).toBe(true);
    expect(validUnsubscribe("u1", newer)).toBe(true);
    set(B, A, true);
    expect(validUnsubscribe("u1", sent)).toBe(true);
    expect(validUnsubscribe("u1", newer)).toBe(true);
    expect(validUnsubscribe("u2", sent)).toBe(false);
    expect(validUnsubscribe("u1", "")).toBe(false);
  });
});

describe("the re-key pass on the console", () => {
  const s = (over: Partial<RekeyStatus>, left: Partial<RekeyStatus["left"]> = {}): RekeyStatus => ({ at: "2026-12-08T08:00:00Z", v2: true, oldKey: false, unreadable: 0, ...over, left: { gmail: 0, logins: 0, payouts: 0, answers: 0, ...left } });
  it("says what's left, and when an old key can go", () => {
    expect(rekeySummary(null).text).toBe("Not checked yet");
    expect(rekeySummary(s({ v2: false }, { answers: null })).text).toBe("v1 · run migration 0047");
    expect(rekeySummary(s({ v2: false }, { answers: 12 })).text).toBe("v1 · saving answers (12 left)");
    expect(rekeySummary(s({ v2: false })).text).toBe("v1 · ready for v2");
    expect(rekeySummary(s({ oldKey: true }, { gmail: 3, logins: 2 }))).toMatchObject({ text: "v2 · 5 to rewrite", tone: "signal" });
    expect(rekeySummary(s({ oldKey: true }))).toMatchObject({ text: "v2 · old key can go", tone: "go" });
    expect(rekeySummary(s({})).text).toBe("v2 · current");
  });
});
