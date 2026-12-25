import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import { pem } from "@/lib/apple-keys";

// Google's side of the Android app. one service account does both jobs: checking what was bought on Google Play, and
// sending alerts to Android phones (Firebase Cloud Messaging). GOOGLE_APP_ACCOUNT is the JSON key file Google gives for
// it, as one line of base64. node's own crypto signs for it, so no Google library is needed

export const PACKAGE = () => process.env.ANDROID_PACKAGE || "com.ivyward.app";
export type Account = { client_email: string; private_key: string; project_id: string };
type Client = { client_info?: { mobilesdk_app_id?: string; android_client_info?: { package_name?: string } }; api_key?: { current_key?: string }[] };

function opened<T>(v: string | undefined): T | null {
  const s = pem(v); // the file itself, or the file in base64
  if (!s) return null;
  try {
    return JSON.parse(s.startsWith("{") ? s : Buffer.from((v ?? "").trim(), "base64").toString("utf8")) as T;
  } catch {
    return null;
  }
}
export function account(): Account | null {
  const a = opened<Partial<Account>>(process.env.GOOGLE_APP_ACCOUNT);
  return a?.client_email && a.private_key && a.project_id ? (a as Account) : null;
}

// what the app needs to be reached by Firebase: the numbers in the google-services.json file Firebase gives for it
// (FIREBASE_APP, as one line of base64). they name our project and open nothing by themselves, so the app is told them by
// the server (api/app/v1/config) and works without them until they're set
export type Reach = { project: string; sender: string; app: string; key: string };
export function reach(): Reach | null {
  const f = opened<{ project_info?: { project_id?: string; project_number?: string }; client?: Client[] }>(process.env.FIREBASE_APP);
  const c = f?.client?.find((x) => x.client_info?.android_client_info?.package_name === PACKAGE());
  const r = { project: f?.project_info?.project_id, sender: f?.project_info?.project_number, app: c?.client_info?.mobilesdk_app_id, key: c?.api_key?.[0]?.current_key };
  return r.project && r.sender && r.app && r.key ? (r as Reach) : null;
}

const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
const held = new Map<string, { token: string; until: number }>();

// a pass for one of Google's services, good for an hour. kept until a few minutes before it ends
export async function googlePass(scope: string, now = Date.now()): Promise<string> {
  const a = account();
  if (!a) throw new Error("GOOGLE_APP_ACCOUNT isn't set");
  const id = `${a.client_email} ${scope}`;
  const old = held.get(id);
  if (old && old.until > now) return old.token;
  const s = Math.floor(now / 1000);
  const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: a.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: s, exp: s + 3600 })}`;
  const assertion = `${head}.${sign("sha256", Buffer.from(head), createPrivateKey(a.private_key)).toString("base64url")}`;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google wouldn't let us in: ${r.status} ${j.error ?? ""}`.trim());
  held.set(id, { token: j.access_token, until: now + ((j.expires_in ?? 3600) - 300) * 1000 });
  return j.access_token;
}
