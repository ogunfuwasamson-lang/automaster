import "server-only";
import { createHash, createPrivateKey, sign, verify, X509Certificate } from "node:crypto";

// Apple's side of the iPhone app: the short signed notes we send Apple (alerts, Sign in with Apple) and the signed
// purchases Apple sends us. node's own crypto does all of it: Apple's server library still brings in jsrsasign, which is
// no longer maintained

export const BUNDLE = () => process.env.APPLE_BUNDLE_ID || "com.ivyward.app";
export const TEAM = () => process.env.APPLE_TEAM_ID ?? "";
// a .p8 key from the Apple Developer site, as one line: its newlines written as \n, or the whole file in base64
export const pem = (v: string | undefined) => {
  const s = (v ?? "").trim();
  if (!s) return "";
  return s.includes("BEGIN") ? s.replace(/\\n/g, "\n") : Buffer.from(s, "base64").toString("utf8");
};

const b64 = (x: object | Buffer) => (Buffer.isBuffer(x) ? x : Buffer.from(JSON.stringify(x))).toString("base64url");

export function signNote(claims: Record<string, unknown>, keyId: string, key: string): string {
  const head = `${b64({ alg: "ES256", kid: keyId, typ: "JWT" })}.${b64(claims)}`;
  return `${head}.${sign("sha256", Buffer.from(head), { key: createPrivateKey(key), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

// Apple Root CA - G3 (https://www.apple.com/certificateauthority/), good until 30 April 2039. sha256
// 63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179
const APPLE_ROOT = "MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==";
// the marks Apple puts in the certificates that sign purchases: 1.2.840.113635.100.6.11.1 on the signer, and
// 1.2.840.113635.100.6.2.1 on the authority above it
const LEAF_MARK = Buffer.from("060a2a864886f7636406" + "0b01", "hex");
const AUTHORITY_MARK = Buffer.from("060a2a864886f7636406" + "0201", "hex");

export class BadSignature extends Error {}

// opens a note signed by the App Store (a transaction, a renewal, a server notification) and proves it's from Apple: the
// certificates it carries must lead to Apple's own root, and the last of them must have signed it
export function openStoreNote<T>(jws: string, roots: Buffer[] = [Buffer.from(APPLE_ROOT, "base64")]): T {
  const bad = (why: string): never => {
    throw new BadSignature(`not signed by the App Store: ${why}`);
  };
  const parts = jws.split(".");
  if (parts.length !== 3) bad("not a signed note");
  let head: { alg?: string; x5c?: unknown };
  let body: T & { signedDate?: number };
  try {
    head = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    body = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return bad("unreadable");
  }
  if (head.alg !== "ES256") bad("the wrong kind of signature");
  const chain = head.x5c;
  if (!Array.isArray(chain) || chain.length !== 3 || !chain.every((c) => typeof c === "string")) return bad("no certificates");
  let certs: X509Certificate[];
  try {
    certs = (chain as string[]).map((c) => new X509Certificate(Buffer.from(c, "base64")));
  } catch {
    return bad("unreadable certificates");
  }
  const [leaf, authority, root] = certs;
  if (!roots.some((r) => createHash("sha256").update(r).digest("hex") === createHash("sha256").update(root.raw).digest("hex"))) bad("not Apple's root");
  if (!authority.ca || !authority.checkIssued(root) || !authority.verify(root.publicKey)) bad("the authority isn't Apple's");
  if (leaf.ca || !leaf.checkIssued(authority) || !leaf.verify(authority.publicKey)) bad("the signer isn't Apple's");
  if (!leaf.raw.includes(LEAF_MARK) || !authority.raw.includes(AUTHORITY_MARK)) bad("certificates for something else");
  // good when it was signed: an old transaction restored on a new phone keeps the certificate of its day
  const at = typeof body.signedDate === "number" ? body.signedDate : Date.now();
  if (at > Date.now() + 10 * 60_000) bad("signed in the future");
  for (const c of certs) if (at < Date.parse(c.validFrom) || at > Date.parse(c.validTo)) bad("certificates out of date");
  if (!verify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: leaf.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(parts[2], "base64url"))) bad("changed after signing");
  return body;
}
