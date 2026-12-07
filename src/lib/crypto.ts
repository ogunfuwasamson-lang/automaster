import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";

// AES-256-GCM for secrets Ivyward must keep: Gmail refresh tokens, portal passwords and security answers, browser
// sessions, payout details. TOKEN_ENCRYPTION_KEY (64 hex characters) is the master key.
//
// v2 (review S8, dec 2026). The master used to encrypt and to key hashes itself, and a blob didn't say which key made
// it, so a leaked key meant re-encrypting everything at once. v2 derives a key for each job from the master (HKDF)
// and names the master in each blob. v1 blobs always open. To use it:
//   1. TOKEN_ENCRYPTION_V2=on: new secrets are written as v2. Off (the default) keeps writing v1, so going back to an
//      older build can still read everything saved meanwhile
//   2. to change the master: TOKEN_ENCRYPTION_KEY_OLD = the current key, TOKEN_ENCRYPTION_KEY = a new one
//      (openssl rand -hex 32). Secrets made with either open, and the daily re-key pass (lib/rekey) rewrites the
//      old ones
//   3. once Agents and system shows none left on the old key, remove TOKEN_ENCRYPTION_KEY_OLD

type Master = { kid: string; raw: Buffer };

function hexKey(name: string): Buffer | null {
  const hex = (process.env[name] ?? "").trim();
  if (!hex) return null;
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`${name} must be 64 hex characters`);
  return Buffer.from(hex, "hex");
}

// which master made a v2 blob: the first 8 hex characters of its hash (names the key without giving it away)
export const kidOf = (raw: Buffer) => createHash("sha256").update(raw).digest("hex").slice(0, 8);

// the masters that are set: the current one first, then the one being replaced
function masters(): Master[] {
  const cur = hexKey("TOKEN_ENCRYPTION_KEY");
  if (!cur) throw new Error("TOKEN_ENCRYPTION_KEY missing or not 64 hex chars");
  const old = hexKey("TOKEN_ENCRYPTION_KEY_OLD");
  return [cur, ...(old && !old.equals(cur) ? [old] : [])].map((raw) => ({ kid: kidOf(raw), raw }));
}

// a key of its own for each job, from the master
const derive = (raw: Buffer, purpose: string) => Buffer.from(hkdfSync("sha256", raw, Buffer.alloc(0), `ivyward/${purpose}/v2`, 32));

export const v2Writes = () => /^(on|1|true|yes)$/i.test((process.env.TOKEN_ENCRYPTION_V2 ?? "").trim());

function seal(key: Buffer, plain: string): string[] {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")];
}

function open(key: Buffer, iv: string, tag: string, body: string): string {
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}

export function encrypt(plain: string): string {
  const [m] = masters();
  if (!v2Writes()) return ["v1", ...seal(m.raw, plain)].join(".");
  return ["v2", m.kid, ...seal(derive(m.raw, "encrypt"), plain)].join(".");
}

export function decrypt(blob: string): string {
  const p = blob.split(".");
  if (p[0] === "v1" && p.length === 4) {
    // made with a master itself; while two are set, the one whose tag checks out
    let failed: unknown = null;
    for (const m of masters()) {
      try {
        return open(m.raw, p[1], p[2], p[3]);
      } catch (e) {
        failed = e;
      }
    }
    throw failed instanceof Error ? failed : new Error("couldn't open the secret");
  }
  if (p[0] === "v2" && p.length === 5) {
    const m = masters().find((x) => x.kid === p[1]);
    if (!m) throw new Error("this secret was made with a key that isn't set any more");
    return open(derive(m.raw, "encrypt"), p[2], p[3], p[4]);
  }
  throw new Error("unknown token format");
}

export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export function newToken(prefix: string): string {
  return `${prefix}_${randomBytes(24).toString("base64url")}`;
}

// a keyed hash: the same input always gives the same output, and nobody without the key can work it out. With v2 on,
// each purpose ("links", ...) hashes with its own key instead of the encryption key
export function keyedHash(s: string, purpose = "hash"): string {
  const [m] = masters();
  return createHmac("sha256", v2Writes() ? derive(m.raw, purpose) : m.raw).update(s).digest("base64url");
}

// every hash `s` can carry from the keys that are set (current and old, v2 and v1): for checking a token handed out
// before a change
export function keyedHashes(s: string, purpose = "hash"): string[] {
  return masters()
    .flatMap((m) => [derive(m.raw, purpose), m.raw])
    .map((k) => createHmac("sha256", k).update(s).digest("base64url"));
}

// for values that must never change, such as the security answers on accounts made before they were saved
// (lib/vault): the hash v1 gave, with the master in use before any change (the old one while one is being replaced)
export function firstKeyHash(s: string): string {
  const ms = masters();
  return createHmac("sha256", (ms[1] ?? ms[0]).raw).update(s).digest("base64url");
}

// a JSON value saved encrypted (a browser session), or null when there's none or it can't be opened any more (made
// with a key that has since been removed): the caller starts without it, as the agents sign in again
export function openJson<T>(blob: string | null | undefined): T | null {
  if (!blob) return null;
  try {
    return JSON.parse(decrypt(blob)) as T;
  } catch {
    return null;
  }
}

// how a current secret starts ("v2.<kid>."), or null while new secrets are written as v1 (nothing to rewrite)
export function currentPrefix(): string | null {
  return v2Writes() ? `v2.${masters()[0].kid}.` : null;
}

// for the console: whether v2 is on, and whether an old key is set
export function keyState(): { v2: boolean; oldKey: boolean } {
  return { v2: v2Writes(), oldKey: masters().length > 1 };
}
