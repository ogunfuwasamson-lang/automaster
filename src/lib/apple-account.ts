import "server-only";
import { BUNDLE, pem, signNote, TEAM } from "@/lib/apple-keys";
import { decrypt, encrypt } from "@/lib/crypto";
import { admin } from "@/lib/supabase/admin";

// Sign in with Apple. Supabase does the signing in; Apple also wants to be told when someone deletes their account, and
// that takes a key it only gives us once, just after they sign in. it's kept encrypted for that one use
const key = () => pem(process.env.APPLE_SIGNIN_KEY);
export const appleReady = () => !!(TEAM() && process.env.APPLE_SIGNIN_KEY_ID && key());

const secret = (now = Math.floor(Date.now() / 1000)) => signNote({ iss: TEAM(), iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: BUNDLE() }, process.env.APPLE_SIGNIN_KEY_ID!, key());

const call = (path: string, body: Record<string, string>) =>
  fetch(`https://appleid.apple.com${path}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: BUNDLE(), client_secret: secret(), ...body }), signal: AbortSignal.timeout(10_000) });

export async function keepAppleKey(userId: string, code: string): Promise<boolean> {
  if (!appleReady()) return false;
  const res = await call("/auth/token", { grant_type: "authorization_code", code });
  const got = (await res.json().catch(() => ({}))) as { refresh_token?: string };
  if (!res.ok || !got.refresh_token) return false;
  const { error } = await admin().from("apple_accounts").upsert({ user_id: userId, refresh_enc: encrypt(got.refresh_token) });
  return !error;
}

// their account is being deleted: Apple forgets that they signed in to Ivyward
export async function revokeApple(userId: string): Promise<boolean> {
  const { data } = await admin().from("apple_accounts").select("refresh_enc").eq("user_id", userId).maybeSingle();
  if (!data || !appleReady()) return false;
  const res = await call("/auth/revoke", { token: decrypt(data.refresh_enc as string), token_type_hint: "refresh_token" });
  return res.ok;
}
