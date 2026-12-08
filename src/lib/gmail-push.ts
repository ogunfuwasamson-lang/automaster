import "server-only";
import { timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { every } from "@/lib/paging";
import { watchInbox } from "@/lib/gmail";
import { needsWatch, watchable } from "@/lib/gmail-push-rules";

// Gmail push notifications (review R4, dec 2026): Gmail tells Ivyward's Pub/Sub topic when a watched inbox changes,
// Pub/Sub posts it to /api/mail/push, and that applicant's inbox check is queued at once. Polling stays as the safety
// net Google advises, slowed to every 6 hours for an inbox with a live watch (lib/inbox-cadence). Off until
// GMAIL_PUSH_TOPIC and GMAIL_PUSH_TOKEN are set and migration 0044 has run; setup in docs/GMAIL_PUSH.md.

export const pushReady = () => !!(process.env.GMAIL_PUSH_TOPIC && process.env.GMAIL_PUSH_TOKEN);

// the token in the push subscription's address (?token=), compared in constant time
export function pushTokenOk(got: string | null): boolean {
  const want = process.env.GMAIL_PUSH_TOKEN;
  if (!want || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

// start or renew one inbox's watch; how it went is kept on the mail account
export async function watchMailbox(userId: string): Promise<boolean> {
  if (!pushReady()) return false;
  const db = admin();
  try {
    const { expiration } = await watchInbox(userId, process.env.GMAIL_PUSH_TOPIC!);
    await db.from("mail_accounts").update({ watch_expires_at: new Date(expiration).toISOString(), watch_error: null }).eq("user_id", userId);
    return true;
  } catch (e) {
    // a Gmail connection made through Composio uses Composio's Google project, and Gmail may refuse a topic in ours:
    // that inbox keeps being polled
    await db.from("mail_accounts").update({ watch_expires_at: null, watch_error: String(e instanceof Error ? e.message : e).slice(0, 300) }).eq("user_id", userId);
    return false;
  }
}

// daily: start the watch of every readable inbox that has none, or renew one with two days or less left
export async function renewWatches(now = new Date(), max = 300): Promise<number> {
  if (!pushReady()) return 0;
  const rows = await every<{ user_id: string; provider: string | null; scopes: string | null; watch_expires_at: string | null }>((a, b) =>
    admin().from("mail_accounts").select("user_id, provider, scopes, watch_expires_at").eq("status", "active").order("user_id").range(a, b),
  );
  let n = 0;
  for (const r of rows.filter((x) => watchable(x) && needsWatch(x.watch_expires_at, now)).slice(0, max)) {
    if (await watchMailbox(r.user_id)) n++;
  }
  return n;
}

// a notification for this inbox: queue its check now, unless one is already waiting (it reads the new mail too)
export async function onPush(email: string): Promise<number> {
  const db = admin();
  const { data } = await db.from("mail_accounts").select("user_id, scopes").in("email", [...new Set([email, email.toLowerCase()])]).eq("status", "active").limit(5);
  let n = 0;
  for (const a of data ?? []) {
    if (!(a.scopes ?? "").includes("gmail.readonly")) continue;
    const { count } = await db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", a.user_id).eq("agent", "system").eq("task", "inbox").in("status", ["queued", "running"]);
    if (count) continue;
    await enqueue({ userId: a.user_id as string, agent: "system", task: "inbox", idempotencyKey: `inbox:${a.user_id}:push:${Math.floor(Date.now() / 60_000)}` });
    n++;
  }
  return n;
}
