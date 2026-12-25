import "server-only";
import { connect, type ClientHttp2Session } from "node:http2";
import { appsBehind, bookOf, shortName } from "@/lib/app/shared";
import type { Look } from "@/lib/app/looks";
import { BUNDLE, pem, signNote, TEAM } from "@/lib/apple-keys";
import { fcmReady, sendFcm } from "@/lib/fcm";
import { onTheirDevice, ourSide, portalSentence, portalStages, yourTurn, type PortalInput, type RunView } from "@/lib/portal-progress";
import { alertsFor, pushPrefs, quietNow, type Alert, type Notice } from "@/lib/push-rules";
import { admin } from "@/lib/supabase/admin";

// alerts on the applicant's phone, and an application's progress on its Lock Screen: an iPhone's go through Apple, an
// Android phone's through Google (lib/fcm). every notice we raise (lib/notify) is looked at once a minute; what to say and
// when is in lib/push-rules. nothing personal goes in an alert: a school's name and what happened, never an essay, a
// number or an address
const key = () => pem(process.env.APPLE_PUSH_KEY);
export const pushReady = () => !!(TEAM() && process.env.APPLE_PUSH_KEY_ID && key());
const HOST = { production: "https://api.push.apple.com", sandbox: "https://api.sandbox.push.apple.com" } as const;
type Env = keyof typeof HOST;

let made: { token: string; at: number } | null = null;
function token(now = Date.now()): string {
  // Apple wants the same token for at least twenty minutes and at most an hour
  if (!made || now - made.at > 45 * 60_000) made = { token: signNote({ iss: TEAM(), iat: Math.floor(now / 1000) }, process.env.APPLE_PUSH_KEY_ID!, key()), at: now };
  return made.token;
}

export type Sent = { ok: boolean; status: number; reason?: string; gone: boolean };
type Push = { env: Env; to: string; body: object; type: "alert" | "background" | "liveactivity"; urgent: boolean; collapse?: string; expires?: number };

// one connection carries every alert of a pass
export class Apns {
  private open = new Map<Env, ClientHttp2Session>();
  constructor(private hosts: Record<Env, string> = HOST) {}
  private session(env: Env): ClientHttp2Session {
    const now = this.open.get(env);
    if (now && !now.closed && !now.destroyed) return now;
    const s = connect(this.hosts[env]);
    s.on("error", () => {}); // each request reports its own failure
    this.open.set(env, s);
    return s;
  }
  send(p: Push): Promise<Sent> {
    return new Promise((done) => {
      const fail = (reason: string) => done({ ok: false, status: 0, reason, gone: false });
      let req;
      try {
        req = this.session(p.env).request({
          ":method": "POST",
          ":path": `/3/device/${p.to}`,
          authorization: `bearer ${token()}`,
          "apns-topic": p.type === "liveactivity" ? `${BUNDLE()}.push-type.liveactivity` : BUNDLE(),
          "apns-push-type": p.type,
          "apns-priority": p.urgent ? "10" : "5",
          "apns-expiration": String(p.expires ?? Math.floor(Date.now() / 1000) + 12 * 3600),
          ...(p.collapse ? { "apns-collapse-id": p.collapse } : {}),
        });
      } catch (e) {
        return fail(String(e));
      }
      let status = 0;
      let text = "";
      req.setEncoding("utf8");
      req.setTimeout(10_000, () => req.close());
      req.on("response", (h) => (status = Number(h[":status"] ?? 0)));
      req.on("data", (d) => (text += d));
      req.on("error", (e) => fail(String(e)));
      req.on("close", () => {
        let reason: string | undefined;
        try {
          reason = text ? (JSON.parse(text) as { reason?: string }).reason : undefined;
        } catch {}
        done({ ok: status === 200, status, reason, gone: status === 410 || /^(BadDeviceToken|Unregistered|ExpiredToken|DeviceTokenNotForTopic)$/.test(reason ?? "") });
      });
      req.end(JSON.stringify(p.body));
    });
  }
  close() {
    for (const s of this.open.values()) s.close();
    this.open.clear();
  }
}

const alertBody = (a: Alert, badge: number, look?: Look) => ({
  aps: { alert: { title: a.title, ...(a.body ? { body: a.body } : {}) }, sound: "default", badge, "thread-id": a.thread, category: a.category, "interruption-level": a.urgent ? "time-sensitive" : "active", "mutable-content": 1 },
  href: a.href,
  ids: a.ids,
  ...(look ? { look } : {}), // the school's landmark: the app puts its picture on the alert (Notices/Service.swift)
});

// the same for an Android phone, where every value is text. the app draws the notification from it
export const alertData = (a: Alert, look?: Look): Record<string, string> => ({
  what: "alert",
  title: a.title,
  body: a.body,
  href: a.href,
  ids: a.ids.join(","),
  kind: a.kind,
  urgent: a.urgent ? "1" : "",
  category: a.category,
  thread: a.thread,
  collapse: a.collapse,
  ...(look ? { look } : {}),
});

// whose each alert is, as the landmark that school has in this person's app
async function looksOf(userId: string, hrefs: string[]): Promise<Map<string, Look>> {
  const db = admin();
  const about = await appsBehind(db, userId, hrefs);
  if (!about.size) return new Map();
  const { data } = await db.from("applications").select("id, created_at, programs(schools(id, name))").eq("user_id", userId).order("created_at").limit(1000);
  const mine = ((data ?? []) as unknown as { id: string; created_at: string; programs: { schools: { id: string; name: string } | null } | null }[]).flatMap((a) => (a.programs?.schools ? [{ app: a.id, at: a.created_at, ...a.programs.schools }] : []));
  const book = bookOf(mine);
  const look = new Map(mine.map((s) => [s.app, book.of(s).look]));
  return new Map([...about].flatMap(([href, app]) => (look.has(app) ? [[href, look.get(app)!] as const] : [])));
}

const sendAlert = (i: Install, a: Alert, badge: number, look: Look | undefined, apns: Apns): Promise<Pick<Sent, "ok" | "status" | "gone">> =>
  i.platform === "android"
    ? sendFcm({ to: i.push_token, data: alertData(a, look), urgent: a.urgent || a.kind === "yours" })
    : apns.send({ env: i.push_env, to: i.push_token, body: alertBody(a, badge, look), type: "alert", urgent: a.urgent || a.kind === "yours", collapse: a.collapse });

type Install = { install_id: string; user_id: string; push_token: string; push_env: Env; platform: "ios" | "android" };
const HOURS = 14; // a notice older than this is no longer news: it stays in the app's updates

// every minute: notices nobody has been alerted to yet. returns how many alerts went out
export async function pushDue(now = new Date(), apns = new Apns()): Promise<number> {
  const reached = [...(pushReady() ? ["ios"] : []), ...(fcmReady() ? ["android"] : [])];
  if (!reached.length) return 0;
  const db = admin();
  const since = new Date(now.getTime() - HOURS * 3600_000).toISOString();
  const { data } = await db.from("notifications").select("id, user_id, kind, title, body, href, dedupe_key, urgent, created_at").is("pushed_at", null).is("resolved_at", null).is("read_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
  const by = new Map<string, Notice[]>();
  for (const n of (data ?? []) as Notice[]) by.set(n.user_id, [...(by.get(n.user_id) ?? []), n]);
  if (!by.size) return 0;
  const users = [...by.keys()].slice(0, 300);
  const [{ data: installs }, { data: people }] = await Promise.all([
    db.from("app_installs").select("install_id, user_id, push_token, push_env, platform").in("platform", reached).not("push_token", "is", null).is("signed_out_at", null).in("user_id", users),
    db.from("profiles").select("id, timezone, push_prefs").in("id", users),
  ]);
  const phones = new Map<string, Install[]>();
  for (const i of (installs ?? []) as Install[]) phones.set(i.user_id, [...(phones.get(i.user_id) ?? []), i]);
  const who = new Map((people ?? []).map((p) => [p.id as string, p]));
  let sent = 0;
  const seen: string[] = [];
  try {
    for (const u of users) {
      const mine = phones.get(u);
      // no phone with alerts on: nothing to send, and signing in tomorrow doesn't bring today's
      if (!mine) {
        seen.push(...by.get(u)!.map((n) => n.id));
        continue;
      }
      const prefs = pushPrefs(who.get(u)?.push_prefs);
      if (quietNow(prefs, (who.get(u)?.timezone as string | null) ?? null, now)) continue; // it goes in the morning, together
      const { send, drop } = alertsFor(by.get(u)!, prefs);
      seen.push(...drop);
      if (!send.length) continue;
      const looks = await looksOf(u, send.map((a) => a.href)).catch(() => new Map<string, Look>());
      const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", u).is("resolved_at", null).is("read_at", null);
      for (const a of send) {
        const out = await Promise.all(mine.map((i) => sendAlert(i, a, count ?? 0, looks.get(a.href), apns).then((r) => ({ i, r }))));
        for (const { i, r } of out) if (r.gone) await db.from("app_installs").update({ push_token: null }).eq("install_id", i.install_id).eq("push_token", i.push_token);
        // sent, or refused for good. a line that dropped is tried again next minute
        if (out.some((x) => x.r.ok) || out.every((x) => x.r.status >= 400 && x.r.status < 500)) {
          seen.push(...a.ids);
          sent += out.filter((x) => x.r.ok).length;
        }
      }
    }
  } finally {
    apns.close();
    for (let i = 0; i < seen.length; i += 200) await db.from("notifications").update({ pushed_at: now.toISOString() }).in("id", seen.slice(i, i + 200));
  }
  return sent;
}

// ---- the Lock Screen: one application's form, from the first page to sent ----

export type Live = { state: "working" | "yours" | "waiting" | "sent" | "ended"; line: string; at: number; of: number; page: string | null };
type AppRow = { id: string; status: string; runner_status: string | null; runner_note: string | null; runner_mode: string | null; runner_state: (RunView & { reason?: string | null; paused?: boolean }) | null; programs: { app_fee_usd: number | null; schools: { name: string } } };

export function liveOf(a: AppRow): Live {
  const st = a.runner_state ?? {};
  const v: PortalInput = { status: a.status, runnerStatus: a.runner_status, reason: st.reason ?? null, note: a.runner_note, paused: st.paused, school: shortName(a.programs.schools.name), fee: a.programs.app_fee_usd, st };
  const stages = portalStages(v);
  const sent = stages.every((s) => s.state === "done");
  const step = st.stepOf && st.stepOf.of > 1 ? st.stepOf : null;
  return {
    state: sent ? "sent" : ["dropped", "withdrawn"].includes(a.status) ? "ended" : yourTurn(v) ? "yours" : a.runner_status === "running" || (onTheirDevice(a.runner_mode) && a.runner_status === "queued") ? "working" : ourSide(v) ? "waiting" : "waiting",
    line: portalSentence(v),
    at: step ? step.at : stages.filter((s) => s.state === "done").length,
    of: step ? step.of : stages.length,
    page: step ? `Page ${step.at} of ${step.of}` : null,
  };
}

// for an Android phone: the app draws its own card from this
export const liveData = (id: string, a: AppRow | null, live: Live | null, over: boolean, yours: boolean, look?: Look): Record<string, string> => ({
  what: "progress",
  application: id,
  school: a ? shortName(a.programs.schools.name) : "",
  over: over ? "1" : "",
  yours: yours ? "1" : "",
  ...(live ? { state: live.state, line: live.line, at: String(live.at), of: String(live.of), page: live.page ?? "" } : {}),
  ...(look ? { look } : {}),
});
const APP_ROW = "id, status, runner_status, runner_note, runner_mode, runner_state, programs(app_fee_usd, schools(name))";
type Activity = { push_token: string; user_id: string; application_id: string; sent: Live | null; created_at: string; app_installs: { install_id: string; push_env: Env; platform: string; push_token: string | null } | null; applications: AppRow | null };

// sends what changed, once a minute, and lets go of the ones that are over
export async function pushActivities(now = new Date(), apns = new Apns()): Promise<number> {
  const ios = pushReady();
  const android = fcmReady();
  if (!ios && !android) return 0;
  const db = admin();
  const { data } = await db.from("app_activities").select(`push_token, user_id, application_id, sent, created_at, app_installs(install_id, push_env, platform, push_token), applications(${APP_ROW})`).is("ended_at", null).limit(1000);
  let n = 0;
  try {
    for (const row of (data ?? []) as unknown as Activity[]) {
      const phone = row.app_installs;
      const onAndroid = phone?.platform === "android";
      if (onAndroid ? !android || !phone.push_token : !ios) continue; // a phone Google can't reach asks for itself (waitingFor)
      const live = row.applications ? liveOf(row.applications) : null;
      const old = now.getTime() - Date.parse(row.created_at) > 7.5 * 3600_000; // the iPhone ends it at eight hours
      const over = !live || live.state === "sent" || live.state === "ended" || old;
      if (!over && JSON.stringify(live) === JSON.stringify(row.sent)) continue;
      const ts = Math.floor(now.getTime() / 1000);
      const yours = live?.state === "yours" && row.sent?.state !== "yours";
      const r = onAndroid
        ? await sendFcm({ to: phone.push_token!, data: liveData(row.application_id, row.applications, live, over, yours), urgent: yours || over, collapse: `form-${row.application_id}`, seconds: 3600 })
        : await apns.send({
            env: phone?.push_env ?? "production",
            to: row.push_token,
            type: "liveactivity",
            urgent: yours || over,
            body: { aps: { timestamp: ts, event: over ? "end" : "update", ...(live ? { "content-state": live } : {}), ...(over ? { "dismissal-date": ts + (live?.state === "sent" ? 1800 : 60) } : { "stale-date": ts + 3600 }), ...(yours ? { alert: { title: "Your turn", body: live!.line }, sound: "default" } : {}) } },
          });
      if (r.ok || r.gone) {
        await db.from("app_activities").update({ sent: live, ...(over || r.gone ? { ended_at: now.toISOString() } : {}) }).eq("push_token", row.push_token);
        if (r.ok) n++;
        else if (onAndroid) await db.from("app_installs").update({ push_token: null }).eq("install_id", phone.install_id).eq("push_token", phone.push_token!);
      }
    }
  } finally {
    apns.close();
  }
  return n;
}

// ---- a phone that asks for itself ----

// some Android phones have no Google services (Huawei's, and many sold in China), and until Firebase is set up none can be
// reached. the app then asks every quarter of an hour: the same alerts by the same rules, and how each form it's showing
// is getting on. since: when it last asked. the answer's "until" is what it sends next time
export async function waitingFor(userId: string, install: string | null, since: Date, now = new Date()) {
  const db = admin();
  const oldest = new Date(now.getTime() - HOURS * 3600_000);
  const from = since > oldest ? since : oldest;
  const [{ data: me }, { data: rows }, { data: forms }] = await Promise.all([
    db.from("profiles").select("timezone, push_prefs").eq("id", userId).maybeSingle(),
    db.from("notifications").select("id, user_id, kind, title, body, href, dedupe_key, urgent, created_at").eq("user_id", userId).is("resolved_at", null).is("read_at", null).gt("created_at", from.toISOString()).order("created_at").limit(100),
    install ? db.from("app_activities").select(`push_token, application_id, applications(${APP_ROW})`).eq("user_id", userId).eq("install_id", install).is("ended_at", null).limit(10) : Promise.resolve({ data: [] }),
  ]);
  const live = [];
  for (const row of (forms ?? []) as unknown as Activity[]) {
    const v = row.applications ? liveOf(row.applications) : null;
    const over = !v || v.state === "sent" || v.state === "ended";
    if (over) await db.from("app_activities").update({ sent: v, ended_at: now.toISOString() }).eq("push_token", row.push_token);
    live.push(liveData(row.application_id, row.applications, v, over, false));
  }
  const prefs = pushPrefs(me?.push_prefs);
  // asleep: nothing now, and the same question again in the morning brings it all together
  if (quietNow(prefs, (me?.timezone as string | null) ?? null, now)) return { alerts: [], live, until: from.toISOString() };
  const { send } = alertsFor((rows ?? []) as Notice[], prefs);
  const looks = send.length ? await looksOf(userId, send.map((a) => a.href)).catch(() => new Map<string, Look>()) : new Map<string, Look>();
  return { alerts: send.map((a) => alertData(a, looks.get(a.href))), live, until: now.toISOString() };
}
