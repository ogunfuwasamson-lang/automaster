import "server-only";
import { account, googlePass, reach } from "@/lib/google-keys";

// alerts on the applicant's Android phone, through Google's Firebase Cloud Messaging. we never send a finished
// notification, only what it's about: the app draws it itself, with the school's picture and the right buttons, and keeps
// what's already been read from popping up again. what to say and when is in lib/push-rules, the same as on an iPhone

export const fcmReady = () => !!(account() && reach());

export type FcmSent = { ok: boolean; status: number; reason?: string; gone: boolean };
export type FcmPush = { to: string; data: Record<string, string>; urgent: boolean; collapse?: string; seconds?: number };

const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
type Trouble = { error?: { status?: string; details?: { errorCode?: string; fieldViolations?: { field?: string }[] }[] } };

export async function sendFcm(p: FcmPush): Promise<FcmSent> {
  try {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${reach()!.project}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${await googlePass(SCOPE)}`, "content-type": "application/json" },
      body: JSON.stringify({ message: { token: p.to, data: p.data, android: { priority: p.urgent ? "HIGH" : "NORMAL", ttl: `${p.seconds ?? 12 * 3600}s`, ...(p.collapse ? { collapse_key: p.collapse } : {}) } } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) return { ok: true, status: r.status, gone: false };
    const e = ((await r.json().catch(() => ({}))) as Trouble).error;
    const reason = e?.details?.find((d) => d.errorCode)?.errorCode ?? e?.status;
    // the app was removed, or its address was given out by another project: nobody is there any more
    const gone = reason === "UNREGISTERED" || reason === "SENDER_ID_MISMATCH" || (r.status === 400 && !!e?.details?.some((d) => d.fieldViolations?.some((f) => f.field === "message.token")));
    // too many at once is a reason to wait a minute, not a refusal
    return { ok: false, status: r.status === 429 || r.status === 401 || r.status === 403 && !gone ? 0 : r.status, reason, gone };
  } catch (e) {
    return { ok: false, status: 0, reason: String(e), gone: false };
  }
}
