import "server-only";
import { createHash } from "node:crypto";
import { decrypt, encrypt } from "@/lib/crypto";
import { calendarConnected, mailConnected } from "@/lib/connected";
import { logEvent } from "@/lib/events";
import { calendarConnectUrl, connectCalendar, gcalReady } from "@/lib/gcal";
import { appUrl, authUrl, composioConnectUrl, composioMail, connect, connectComposio, dropComposio, gmailConfigured } from "@/lib/gmail";

// connecting Gmail or Google Calendar from a phone app. the sign-in opens in the phone's own browser sheet, which isn't
// signed in to Ivyward, so the trip carries a sealed note of who started it and what they were connecting. the app
// also keeps a secret and sends only its fingerprint (as in PKCE): whoever picks up the link on the way back can't
// finish without that secret and the same account
export type What = "gmail" | "calendar";
type Trip = { u: string; w: What; a: string | null; c: string; e: number };
const TRIP_MS = 15 * 60_000;

const seal = (t: Trip) => Buffer.from(encrypt(JSON.stringify(t))).toString("base64url");
function open(t: string): Trip | null {
  try {
    const x = JSON.parse(decrypt(Buffer.from(t, "base64url").toString())) as Trip;
    return x.e > Date.now() ? x : null;
  } catch {
    return null;
  }
}
const landing = () => `${appUrl()}/auth/app/connected`;

export async function startConnect(userId: string, what: What, challenge: string): Promise<{ url: string } | { trip: string } | { error: string; code: "unavailable" | "error" }> {
  if (what === "gmail" ? !gmailConfigured() : !gcalReady()) return { error: "This isn't available right now. Try again later.", code: "unavailable" };
  const trip = (a: string | null) => seal({ u: userId, w: what, a, c: challenge, e: Date.now() + TRIP_MS });
  // google's own screen hands back a code; composio keeps the connection and only says it's done
  if (what === "gmail" && !composioMail()) return { url: authUrl(trip(null), landing()) };
  try {
    // composio needs the return address before it says which connection it made, so the address carries a note
    // without it, and the app gets the full one
    const c = what === "gmail" ? await composioConnectUrl(userId, landing()) : await calendarConnectUrl(userId, landing());
    return "ready" in c ? { trip: trip(c.accountId) } : { url: c.url, trip: trip(c.accountId) };
  } catch (e) {
    await logEvent({ userId, actor: "system", action: what === "gmail" ? "mail.connect_failed" : "calendar.connect_failed", context: { error: String((e as Error)?.message ?? e).slice(0, 500), via: "app", stage: "start" } }).catch(() => "");
    return { error: "We couldn't open Google's sign-in. Try again in a minute.", code: "error" };
  }
}

export async function finishConnect(userId: string, o: { trip: string; verifier: string; code?: string }): Promise<{ ok: true; email?: string; dates?: number } | { ok: false; error: string; code: "expired" | "scope" | "error" }> {
  const t = open(o.trip);
  if (!t || t.u !== userId || createHash("sha256").update(o.verifier).digest("base64url") !== t.c || (!t.a && !o.code)) return { ok: false, error: "That sign-in has expired. Start it again.", code: "expired" };
  try {
    if (t.w === "calendar") return { ok: true, dates: await calendarConnected(userId, await connectCalendar(userId, t.a!)) };
    const email = t.a ? await connectComposio(userId, t.a) : await connect(userId, o.code!, landing());
    await mailConnected(userId, email);
    return { ok: true, email };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent({ userId, actor: "system", action: t.w === "gmail" ? "mail.connect_failed" : "calendar.connect_failed", context: { error: msg.slice(0, 500), via: "app" } }).catch(() => "");
    // a half-made composio connection would be reused next time and fail the same way: start clean
    if (t.w === "gmail" && t.a && !/belongs to someone else/.test(msg)) await dropComposio(t.a);
    return /permission|offline|scope|insufficient/i.test(msg)
      ? { ok: false, error: "Google didn't give us permission to send and read email. Connect again and tick every box.", code: "scope" }
      : { ok: false, error: "We couldn't connect. Try again in a minute.", code: "error" };
  }
}
