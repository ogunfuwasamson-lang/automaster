import "server-only";
import { calledFrom } from "@/lib/names";
import { createHash, randomUUID } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { localHour } from "@/lib/activity";
import { loadToday } from "@/lib/today-data";
import { approvedTemplates, markRead, sendTemplate, sendText, submitTemplate, whatsappReady } from "@/lib/whatsapp";
import { chat, getFlow, onboardStep, resumeSetup, send, sendShortlist, signup, type Msg } from "@/lib/whatsapp-onboard";
import * as F from "@/lib/whatsapp-flow";
import { codeIn, codeUse, DIAL_FOR, followupText, inWindow, isStart, isStop, linkUrl, masked, maskEmail, newCode, phoneFrom, rankNudges, shouldSend, TEMPLATES, TEMPLATE_DEFS, weeklySummary, type Contact, type PreNudge } from "@/lib/whatsapp-rules";
import { SITE } from "@/lib/site";
import { every } from "@/lib/paging";
import { emailHtml } from "@/lib/email-layout";
import { sendSystem, systemMailReady } from "@/lib/mailer";
import { ensureAiWorks, isOutage } from "@/lib/ai-health";
import { yourTurn } from "@/lib/portal-progress";
import { FORMS } from "@/lib/essay-questions";
import { essayWaiting } from "@/lib/essay-ask";
import { counted } from "@/lib/caught";
import { cleanSchool } from "@/lib/match-rules";

// WhatsApp for applicants: turning it on in Settings and linking their number, every message coming in (new numbers
// sign up and set up in the chat, lib/whatsapp-onboard), Ivyward AI's replies, STOP, and the one message when
// something needs them (the worker's hourly sweep). lib/whatsapp-rules holds the sweep's rules.

type Row = Contact & { user_id: string; code: string; last_inbound_at: string | null };
const db = () => admin();

// linked: their number was linked at some point (it stays true after STOP, so setup doesn't ask again)
// canMessage: Ivyward can send them the Connect message (its template is approved); sent: the last one, in the last
// day, and why it didn't arrive if it didn't
export type WhatsAppState = {
  status: "off" | "pending" | "active" | "stopped";
  code?: string;
  link?: string;
  phone?: string;
  linked?: boolean;
  canMessage?: boolean;
  sent?: { to: string; at: string; failed?: string };
};

export async function whatsappState(userId: string): Promise<WhatsAppState> {
  const { data } = await db().from("whatsapp_contacts").select("status, code, phone, linked_at").eq("user_id", userId).maybeSingle();
  if (!data) return { status: "off" };
  // a short code on an account that's already linked no longer moves it: Settings shows a new one
  if (data.phone && (data.code as string).length < 12) {
    const code = newCode();
    const { error } = await db().from("whatsapp_contacts").update({ code }).eq("user_id", userId);
    if (!error) data.code = code;
  }
  const base: WhatsAppState = { status: data.status as WhatsAppState["status"], code: data.code as string, link: linkUrl(data.code as string), ...(data.phone ? { phone: masked(data.phone as string) } : {}), linked: !!data.linked_at };
  if (data.status !== "pending") return base;
  const [live, sent] = await Promise.all([whatsappReady() ? approvedTemplates().catch(() => new Set<string>()) : Promise.resolve(new Set<string>()), lastConnect(userId)]);
  return { ...base, canMessage: CONNECT_BY_MESSAGE && live.has(TEMPLATES.connect), ...(sent ? { sent } : {}) };
}

// ---- linking by their number: Ivyward messages them first, they tap Connect (the template's button carries their
// IVY code, so the tap links exactly like sending the code) ----

// on only with the founder's yes: Meta approved the Connect message as MARKETING, not utility (30 nov 2026), so each
// one costs about 2-5 cents instead of about 1 (founder's rule: cost changes are his call). on since 5 dec 2026,
// founder's yes: 115 applicants had a code and never linked (37% of those given one), most never messaged at all
export const CONNECT_BY_MESSAGE = true;

const hashPhone = (phone: string) => createHash("sha256").update(`wa:${phone}`).digest("hex").slice(0, 32);
const SENDS_PER_DAY = 3; // per account
const SENDS_PER_NUMBER = 2; // per number, across accounts: a number typed by someone else isn't messaged again and again

const FAILED: Record<number, string> = {
  131026: "That number isn't on WhatsApp. Check it, or send the code from WhatsApp below.",
  131049: "WhatsApp didn't deliver it. Send the code from WhatsApp below instead.",
};

async function lastConnect(userId: string): Promise<WhatsAppState["sent"] | null> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data } = await db().from("events").select("action, context, created_at").eq("user_id", userId).in("action", ["whatsapp.connect_sent", "whatsapp.connect_failed"]).gte("created_at", since).order("created_at", { ascending: false }).limit(2);
  const last = (data ?? []).find((e) => e.action === "whatsapp.connect_sent");
  if (!last) return null;
  const ctx = (last.context ?? {}) as { to?: string; wamid?: string };
  const fail = (data ?? []).find((e) => e.action === "whatsapp.connect_failed" && (e.context as { wamid?: string } | null)?.wamid === ctx.wamid);
  const code = (fail?.context as { code?: number } | null)?.code ?? null;
  return { to: ctx.to ?? "", at: last.created_at as string, ...(fail ? { failed: (code && FAILED[code]) || "WhatsApp didn't deliver it. Check the number, or send the code from WhatsApp below." } : {}) };
}

export async function connectByMessage(userId: string, typed: string, country: string | null): Promise<{ ok: true; state: WhatsAppState } | { ok: false; error: string }> {
  const { data: c } = await db().from("whatsapp_contacts").select("status, code, consented_at").eq("user_id", userId).maybeSingle();
  if (!c?.consented_at) return { ok: false, error: "Agree to messages on WhatsApp first." };
  if (c.status !== "pending") return { ok: true, state: await whatsappState(userId) };
  const phone = phoneFrom(typed, country ? (DIAL_FOR[country.toUpperCase()] ?? null) : null);
  if (!phone) return { ok: false, error: "That doesn't look like a WhatsApp number. Type it with the country code, like +234 803 123 4567." };
  if (!CONNECT_BY_MESSAGE || !whatsappReady() || !(await approvedTemplates()).has(TEMPLATES.connect)) return { ok: false, error: "Sending the message isn't available yet. Open WhatsApp and send your code instead." };
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const h = hashPhone(phone);
  const [{ count: mine }, { count: toNumber }] = await Promise.all([
    db().from("events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("action", "whatsapp.connect_sent").gte("created_at", since),
    db().from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.connect_sent").eq("context->>h", h).gte("created_at", since),
  ]);
  if ((mine ?? 0) >= SENDS_PER_DAY) return { ok: false, error: "That's the most messages I can send today. Open WhatsApp and send your code instead." };
  if ((toNumber ?? 0) >= SENDS_PER_NUMBER) return { ok: false, error: "That number has had this message already today. Open WhatsApp and send your code instead." };
  const { data: u } = await db().auth.admin.getUserById(userId);
  let wamid = "";
  try {
    wamid = await sendTemplate(phone, TEMPLATES.connect, [(await firstName(userId)) || "there", maskEmail(u.user?.email ?? "") || "on Ivyward"], null, [c.code as string]);
  } catch (e) {
    console.error("whatsapp connect failed", e);
    return { ok: false, error: "I couldn't send it to that number. Check it, or open WhatsApp and send your code instead." };
  }
  await logEvent({ userId, actor: "user", action: "whatsapp.connect_sent", channel: "whatsapp", context: { to: masked(phone), h, wamid } }).catch(() => "");
  return { ok: true, state: await whatsappState(userId) };
}

// Meta says the Connect message wasn't delivered (not on WhatsApp, or not delivered): the setup page shows why
export async function connectFailed(wamid: string, code: number | null): Promise<void> {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const { data: ev } = await db().from("events").select("user_id").eq("action", "whatsapp.connect_sent").eq("context->>wamid", wamid).gte("created_at", since).limit(1).maybeSingle();
  if (!ev?.user_id) return;
  await logEvent({ userId: ev.user_id as string, actor: "agent:whatsapp", action: "whatsapp.connect_failed", channel: "whatsapp", context: { wamid, code } }).catch(() => "");
}

// they ticked the consent and turned it on: a code to send from their WhatsApp, or straight back on if the number is
// already linked
export async function turnOn(userId: string): Promise<WhatsAppState> {
  const { data: cur } = await db().from("whatsapp_contacts").select("status, code, phone").eq("user_id", userId).maybeSingle();
  const now = new Date().toISOString();
  if (cur) {
    const status = cur.phone ? "active" : "pending";
    await db().from("whatsapp_contacts").update({ status, consented_at: now, stopped_at: null, updated_at: now }).eq("user_id", userId);
  } else {
    for (let i = 0; i < 5; i++) {
      const { error } = await db().from("whatsapp_contacts").insert({ user_id: userId, code: newCode(), status: "pending", consented_at: now });
      if (!error) break;
    }
  }
  await logEvent({ userId, actor: "user", action: "whatsapp.turned_on" }).catch(() => "");
  return whatsappState(userId);
}

export async function turnOff(userId: string): Promise<WhatsAppState> {
  const now = new Date().toISOString();
  await db().from("whatsapp_contacts").update({ status: "stopped", stopped_at: now, updated_at: now }).eq("user_id", userId);
  await logEvent({ userId, actor: "user", action: "whatsapp.turned_off" }).catch(() => "");
  return whatsappState(userId);
}

async function firstName(userId: string): Promise<string> {
  const { data } = await db().from("profiles").select("full_name, profile, portal_details").eq("id", userId).maybeSingle();
  const me = (data?.profile as { identity?: { full_name?: string; citizenship?: string } } | null)?.identity;
  return calledFrom(data?.portal_details, me?.full_name || (data?.full_name as string | null), me?.citizenship) ?? "";
}

// ---- messages coming in (api/whatsapp/webhook) ----

export type Inbound = Msg;

const WELCOME = (first: string) =>
  `You're set${first ? `, ${first}` : ""}. I'll message you here when one of your applications needs you: at most once a week, or a bit more often when a deadline is close.\n\nYou can also ask me anything about your applications here, or type *help* to see what else I can do. Reply STOP to turn these messages off.`;

// Meta sends a message again when our answer to the first was slow: the second copy is dropped (one server, so what it
// has seen in the last quarter of an hour is enough)
const seen = new Map<string, number>();
function seenAlready(id: string): boolean {
  const now = Date.now();
  if (seen.size > 2000) for (const [k, at] of seen) if (now - at > 15 * 60_000) seen.delete(k);
  if (id && now - (seen.get(id) ?? 0) < 15 * 60_000) return true;
  if (id) seen.set(id, now);
  return false;
}
// codes that didn't work, by number: past five in a day, codes from it aren't read
const wrongCodes = new Map<string, { n: number; since: number }>();
function wrongCode(phone: string): number {
  const w = wrongCodes.get(phone);
  const cur = w && Date.now() - w.since < 86_400_000 ? w : { n: 0, since: Date.now() };
  cur.n += 1;
  wrongCodes.set(phone, cur);
  return cur.n;
}
const codesUsedUp = (phone: string) => {
  const w = wrongCodes.get(phone);
  return !!w && Date.now() - w.since < 86_400_000 && w.n >= 5;
};

// a number was put on an account: its owner hears about it by email, whoever did it
async function tellLinked(userId: string, phone: string, before: string | null): Promise<void> {
  const { data: u } = await db().auth.admin.getUserById(userId);
  const email = u.user?.email;
  if (!email || !systemMailReady()) return;
  const what = before && before !== phone ? `Ivyward's WhatsApp messages for your account moved from ${masked(before)} to ${masked(phone)}.` : `The WhatsApp number ${masked(phone)} is now connected to your Ivyward account.`;
  await sendSystem({
    to: email,
    subject: before && before !== phone ? "Your Ivyward WhatsApp number changed" : "WhatsApp is connected to your Ivyward account",
    text: `${what} It can read about your applications and sign them.\n\nWas that you? There's nothing to do. If it wasn't, turn WhatsApp off now: ${SITE.url}/settings`,
    html: emailHtml({
      preheader: what,
      kicker: "Your account",
      headline: before && before !== phone ? "Your WhatsApp number changed" : "WhatsApp is connected",
      blocks: [
        { t: "p", text: `${what} It can read about your applications and sign them.` },
        { t: "p", text: "Was that you? There's nothing to do. If it wasn't, turn WhatsApp off in Settings now." },
        { t: "button", label: "Open Settings", href: `${SITE.url}/settings` },
      ],
    }),
    tag: "whatsapp-linked",
  });
}

export async function handleInbound(m: Inbound): Promise<string> {
  if (seenAlready(m.id)) return "duplicate";
  const text = m.text.trim();
  const now = new Date().toISOString();
  // linking from setup or Settings: they send the code the website showed them, or tap Connect on the message
  // Ivyward sent to the number they typed (its payload is the code)
  const code = (text ? codeIn(text) : null) ?? (m.reply ? codeIn(m.reply) : null);
  if (code) {
    const { data: found } = codesUsedUp(m.from) ? { data: null } : await db().from("whatsapp_contacts").select("user_id, status, code, phone").eq("code", code).maybeSingle();
    const { data: mine } = await db().from("whatsapp_contacts").select("user_id").eq("phone", m.from).eq("status", "active").maybeSingle();
    const c = found as { user_id: string; status: string; code: string; phone: string | null } | null;
    const use = codeUse(c, m.from);
    // Connect tapped twice, or the code sent again: this number is on already
    if (use === "same" || (use === "refuse" && !c && mine)) {
      await markRead(m.id);
      await db().from("whatsapp_contacts").update({ last_inbound_at: now, updated_at: now }).eq("phone", m.from);
      await sendText(m.from, "This number is already connected to your Ivyward account. Type *help* to see what I can do here.");
      return "already linked";
    }
    if (use === "refuse") {
      wrongCode(m.from);
      await markRead(m.id);
      await sendText(m.from, `That code doesn't work any more. Open Settings on ${SITE.url.replace(/^https?:\/\//, "")} for a new one.`);
      return "code refused";
    }
    if (c) {
      // the number moves to whoever sent the code: one account per number. the code is spent: a new one takes its place
      await db().from("whatsapp_contacts").update({ phone: null, status: "pending", updated_at: now }).eq("phone", m.from).neq("user_id", c.user_id);
      await db().from("whatsapp_contacts").update({ phone: m.from, status: "active", code: newCode(), linked_at: now, last_inbound_at: now, stopped_at: null, updated_at: now }).eq("user_id", c.user_id);
      await logEvent({ userId: c.user_id, actor: "user", action: "whatsapp.linked", channel: "whatsapp", context: { via: m.reply ? "connect" : "code", to: masked(m.from), moved: !!c.phone && c.phone !== m.from } }).catch(() => "");
      await tellLinked(c.user_id, m.from, c.phone).catch((e) => console.error("whatsapp linked notice failed", e));
      await markRead(m.id);
      await sendText(m.from, WELCOME(await firstName(c.user_id as string)));
      // something to look at straight away: the shortlist setup just made, as a list they can open and start from
      await sendShortlist(c.user_id as string, m.from).catch(counted("whatsappSend", 0));
      return "linked";
    }
  }
  const { data: c } = await db().from("whatsapp_contacts").select("user_id, status").eq("phone", m.from).maybeSingle();
  // a number we don't know: they start here (lib/whatsapp-onboard), from the email onwards
  if (!c) {
    await markRead(m.id);
    return signup(m);
  }
  const userId = c.user_id as string;
  await db().from("whatsapp_contacts").update({ last_inbound_at: now, updated_at: now }).eq("user_id", userId);
  if (isStop(text)) {
    await db().from("whatsapp_contacts").update({ status: "stopped", stopped_at: now }).eq("user_id", userId);
    await logEvent({ userId, actor: "user", action: "whatsapp.stopped" }).catch(() => "");
    await sendText(m.from, "Done: no more messages here. You can turn them back on in Settings on tryivyward.com, or reply START.");
    return "stopped";
  }
  if (isStart(text)) {
    await db().from("whatsapp_contacts").update({ status: "active", stopped_at: null }).eq("user_id", userId);
    await sendText(m.from, WELCOME(await firstName(userId)));
    return "started";
  }
  if (c.status === "stopped") return "ignored";
  await markRead(m.id);
  const flow = await getFlow(m.from);
  if (flow && flow.user_id === userId && flow.step !== "done") return onboardStep(userId, m, flow);
  // no level or no regions yet (an account made on the website): the setup questions come here first
  const resumed = await resumeSetup(userId, m, flow && flow.user_id === userId ? flow : null).catch(counted("whatsappSend", null));
  if (resumed) return resumed;
  return chat(userId, m, flow && flow.user_id === userId ? flow : null);
}

// Ivyward AI's answer to their message, in the same conversation as the dashboard's chat. a question with a few
// answers comes with them as buttons or a list, and a tapped answer comes back as if typed (lib/whatsapp-onboard)
export async function replyWithAi(userId: string, text: string, messageId: string): Promise<string> {
  const { data: c } = await db().from("whatsapp_contacts").select("phone, status, last_inbound_at").eq("user_id", userId).maybeSingle();
  if (!c?.phone || c.status !== "active") return "not on";
  if (!c.last_inbound_at || Date.now() - Date.parse(c.last_inbound_at as string) > 23.5 * 3600_000) return "window closed";
  const { data: last } = await db().from("interview_turns").select("session_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const session = (last?.session_id as string) ?? randomUUID();
  const { interviewTurn } = await import("@/agents/interviewer");
  let out: F.Out;
  // the AI is paused: say so once a day, keep their message, and answer it when it's back (the job waits). it used to say
  // "try again in a few minutes" for as long as the pause lasted: 38 messages in three days, dec 2026
  try {
    await ensureAiWorks();
  } catch (e) {
    if (!isOutage(e)) throw e;
    const day = new Date(Date.now() - 86_400_000).toISOString();
    const { count: told } = await db().from("events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("action", "whatsapp.paused_notice").gte("created_at", day);
    if (!told) {
      await sendText(c.phone as string, "The agents are paused on our side right now, so I can't answer questions yet. I've kept your message and I'll reply here when they're back. *status* and *shortlist* still work.", messageId || undefined);
      await logEvent({ userId, actor: "agent:whatsapp", action: "whatsapp.paused_notice", channel: "whatsapp" }).catch(() => "");
    }
    throw e;
  }
  try {
    const turn = await interviewTurn(userId, session, text, false, "whatsapp");
    out = F.askOut(F.waText(turn.reply as string), turn.ask ?? null, (o) => F.answerId(o));
  } catch {
    out = { kind: "text", body: "I can't answer right now. Type *status* to see where your applications stand, or try again in a few minutes." };
  }
  await send(c.phone as string, out, messageId);
  await logEvent({ userId, actor: "agent:whatsapp", action: "whatsapp.replied", channel: "whatsapp" }).catch(() => "");
  return "replied";
}

// ---- the one message when something needs them (worker, hourly) ----

async function lastActive(userId: string): Promise<string | null> {
  const [{ data: ev }, { data: turn }] = await Promise.all([
    db().from("events").select("created_at").eq("user_id", userId).eq("actor", "user").not("action", "like", "whatsapp.%").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("interview_turns").select("created_at").eq("user_id", userId).eq("role", "user").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const t = [ev?.created_at, turn?.created_at].filter(Boolean) as string[];
  return t.sort().at(-1) ?? null;
}

// what a signed application's form, their credits, a fresh submission and the Sunday summary say for one applicant
// (lib/whatsapp-rules PreNudge). each piece is a small query; a failure leaves that piece out
async function preNudgeFor(userId: string, apps: { status: string }[], next: string | null, tz: string, now: Date): Promise<PreNudge> {
  const school = (r: { programs?: unknown }) => cleanSchool((r.programs as { schools?: { name?: string } } | null)?.schools?.name ?? "your school");
  const [{ data: stuck }, { count: parked }, { data: fresh }, essay] = await Promise.all([
    db().from("applications").select("id, target_deadline, runner_mode, runner_note, runner_state, programs(schools(name))").eq("user_id", userId).eq("status", "packet_approved").eq("runner_status", "needs_you").order("target_deadline", { ascending: true, nullsFirst: false }).limit(5),
    db().from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "queued").ilike("last_error", "budget:%credits%"),
    db().from("applications").select("id, submitted_at, programs(schools(name))").eq("user_id", userId).in("status", ["submitted", "under_review"]).gte("submitted_at", new Date(now.getTime() - 3 * 86_400_000).toISOString()).order("submitted_at", { ascending: false }).limit(1),
    essayWaiting(userId, now.toISOString().slice(0, 10)),
  ]);
  let credits = (parked ?? 0) > 0;
  // a checkout they opened in the last week that never completed, and nothing bought since (founder, 6 dec 2026:
  // people whose payment failed get the same message). the pending rows carry the account's id and the time
  if (!credits) {
    const { data: tries } = await db().from("billing_settings").select("key").like("key", `pending:ivw_%_${userId.slice(0, 8)}_%`).limit(20);
    const last = Math.max(0, ...(tries ?? []).map((t) => parseInt(String(t.key).split("_").pop() ?? "0", 36) || 0));
    if (last && now.getTime() - last < 7 * 86_400_000) {
      const { count: paid } = await db().from("events").select("id", { count: "exact", head: true }).eq("user_id", userId).in("action", ["billing.pack_paid", "billing.pro_started"]).gte("created_at", new Date(last).toISOString());
      credits = !paid;
    }
  }
  let form: PreNudge["form"] = null;
  for (const a of stuck ?? []) {
    const note = String(a.runner_note ?? "");
    const reason = String((a.runner_state as { reason?: string } | null)?.reason ?? "");
    // stopped on our side (a page the agents can't get past): there's no step for them to do, and the app says so
    if (!yourTurn({ status: "packet_approved", runnerStatus: "needs_you", reason, note })) continue;
    if (/paused by you/i.test(note) || reason === "paused") continue; // their own pause: never chased
    if (/credits/i.test(note)) {
      credits = true;
      continue;
    }
    const { count: open } = await db().from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("application_id", a.id).eq("status", "open").or(FORMS);
    // a check to pass in the live browser; a site that refuses cloud browsers outright needs their Chrome (a step)
    const check = a.runner_mode === "cloud" && !/refuses cloud browsers/i.test(note) && (reason === "captcha" || /live browser|bot check|captcha|robot|human/i.test(note));
    form = { appId: a.id as string, school: school(a), kind: open ? "questions" : check ? "check" : "step", count: open ?? 0, deadline: (a.target_deadline as string | null) ?? null };
    break;
  }
  // Sunday from 4pm where they are: where things stand and the next step
  const sunday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(now) === "Sun" && localHour(tz, now) >= 16;
  const week = sunday ? weeklySummary(apps, next) : null;
  const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  const f = fresh?.[0];
  // their best matches, emailed in the last few days: the same four things here (lib/best-matches)
  const { data: told } = await db().from("events").select("context").eq("user_id", userId).eq("action", "matches.sent").gte("created_at", new Date(now.getTime() - 4 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const best = (told?.context as unknown as PreNudge["best"]) ?? null;
  return { form, essay, credits, submitted: f ? { appId: f.id as string, school: school(f) } : null, weekly: week ? { week: localDay, ...week } : null, best };
}

// a template Meta hasn't been sent goes for its review by itself, once (it used to wait for someone to press the button
// in Admin). what Meta said is kept beside its name
async function sendNewTemplates(live: Set<string>): Promise<void> {
  const missing = TEMPLATE_DEFS.filter((t) => !live.has(t.name));
  if (!missing.length || !live.size) return; // none at all: Meta didn't answer this time
  const KEY = "whatsapp:templates";
  const { data } = await db().from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  let asked: Record<string, string> = {};
  try {
    asked = JSON.parse((data?.value as string | undefined) ?? "{}") as Record<string, string>;
  } catch {
    asked = {};
  }
  const fresh = missing.filter((t) => !(t.name in asked));
  if (!fresh.length) return;
  for (const t of fresh) asked[t.name] = await submitTemplate(t).then((r) => r.status ?? "sent", (e) => String(e).slice(0, 200));
  await db().from("billing_settings").upsert({ key: KEY, value: JSON.stringify(asked) });
}

// how often each message went to them lately, by key (the sweep's own log)
async function sentHistory(userId: string): Promise<Map<string, { count: number; lastAt: string | null }>> {
  const { data } = await db().from("events").select("created_at, context").eq("user_id", userId).eq("action", "whatsapp.sent").gte("created_at", new Date(Date.now() - 45 * 86_400_000).toISOString()).order("created_at", { ascending: true }).limit(500);
  const out = new Map<string, { count: number; lastAt: string | null }>();
  for (const e of data ?? []) {
    const key = (e.context as { key?: string } | null)?.key;
    if (!key) continue;
    const h = out.get(key) ?? { count: 0, lastAt: null };
    out.set(key, { count: h.count + 1, lastAt: e.created_at as string });
  }
  return out;
}

export async function sweepWhatsApp(now = new Date()): Promise<{ checked: number; sent: number }> {
  if (!whatsappReady()) return { checked: 0, sent: 0 };
  // every linked number, not the first 1,000 (review R3)
  const data = await every((a, b) =>
    db().from("whatsapp_contacts").select("user_id, code, status, phone, last_sent_at, last_sent_key, last_inbound_at").eq("status", "active").not("phone", "is", null).order("user_id").range(a, b),
  );
  const live = await approvedTemplates();
  await sendNewTemplates(live).catch(counted("whatsappSend", undefined));
  let sent = 0;
  for (const c of data as unknown as Row[]) {
    // cheap checks before loading anything: one message we start a day, and daytime where they are
    if (c.last_sent_at && now.getTime() - Date.parse(c.last_sent_at) < 20 * 3600_000) continue;
    const { data: prof } = await db().from("profiles").select("timezone").eq("id", c.user_id).maybeSingle();
    const tz = (prof?.timezone as string | null) ?? "Africa/Lagos";
    const hour = localHour(tz, now);
    if (hour < 9 || hour >= 20) continue;
    const active = await lastActive(c.user_id);
    if (active && now.getTime() - Date.parse(active) < 3 * 3600_000) continue;
    const today = await loadToday(c.user_id).catch(counted("whatsappSend", null));
    if (!today) continue;
    const day = now.toISOString().slice(0, 10);
    // after (or near) an admission: the decision watch, offer replies, the move's steps, fares, sponsors
    const after = await import("@/lib/whatsapp-after").then((x) => x.afterNudgeFor(c.user_id, day)).catch(counted("whatsappSend", ({})));
    const pre = await preNudgeFor(c.user_id, today.input.apps, today.task?.title ?? null, tz, now).catch(counted("whatsappSend", ({})));
    const ranked = rankNudges(today.input, today.map.pendingAdmission, await firstName(c.user_id), day, live, after, pre);
    if (!ranked.length) continue;
    const history = await sentHistory(c.user_id);
    const nudge = ranked.find((n) => shouldSend(c, n, { lastActiveAt: active, now, localHour: hour, history: history.get(n.key) ?? { count: 0, lastAt: null } }).ok);
    if (!nudge) continue;
    try {
      // a written application while their chat is open: the PDF to read and sign, instead of the notice
      let id = "";
      let kind = "template";
      if (nudge.appId && inWindow(c.last_inbound_at, now)) {
        const W = await import("@/lib/whatsapp-sign");
        if (await W.offerSign(c.user_id, c.phone!, nudge.appId).catch(counted("whatsappSend", false))) kind = "sign_pdf";
      }
      if (kind === "template") id = await sendTemplate(c.phone!, nudge.template, nudge.params, nudge.path, nudge.quickReplies);
      await db().from("whatsapp_contacts").update({ last_sent_at: now.toISOString(), last_sent_key: nudge.key, updated_at: now.toISOString() }).eq("user_id", c.user_id);
      await logEvent({ userId: c.user_id, actor: "agent:whatsapp", action: "whatsapp.sent", context: { template: nudge.template, key: nudge.key, kind, id } }).catch(() => "");
      sent++;
    } catch (e) {
      await logEvent({ userId: c.user_id, actor: "agent:whatsapp", action: "whatsapp.failed", context: { template: nudge.template, error: String(e).slice(0, 300) } }).catch(() => "");
    }
  }
  return { checked: data?.length ?? 0, sent };
}

// ---- one follow-up while the 24-hour window is open (agents/whatsapp "followup", queued by the operator) ----

// their next step, in the chat. dryRun composes it without sending (to read the wording first). sent once per
// step, only in daytime where they are, not while they're on Ivyward, and never after STOP.
export async function sendFollowup(userId: string, o: { dryRun?: boolean; now?: Date } = {}): Promise<{ status: string; key?: string; body?: string }> {
  const now = o.now ?? new Date();
  const { data: c } = await db().from("whatsapp_contacts").select("status, phone, last_inbound_at, last_sent_at, last_sent_key").eq("user_id", userId).maybeSingle();
  if (!c || c.status !== "active" || !c.phone) return { status: "not on" };
  if (!inWindow(c.last_inbound_at as string | null, now)) return { status: "window closed" };
  if (!o.dryRun && !whatsappReady()) return { status: "whatsapp not set up" };
  const { data: prof } = await db().from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const hour = localHour((prof?.timezone as string | null) ?? "Africa/Lagos", now);
  const active = await lastActive(userId);
  // a dry run still composes the message, and says what would hold it back right now
  const hold = hour < 8 || hour >= 21 ? "night where they are" : active && now.getTime() - Date.parse(active) < 2 * 3600_000 ? "on Ivyward now" : null;
  if (hold && !o.dryRun) return { status: hold };
  const today = await loadToday(userId).catch(counted("whatsappSend", null));
  if (!today?.task) return { status: "nothing waiting for them" };
  const msg = followupText(today.task, await firstName(userId), SITE.url);
  if (c.last_sent_key === msg.key) return { status: "already sent this", key: msg.key };
  if (o.dryRun) return { status: hold ? `dry run (now: ${hold})` : "dry run", ...msg };
  const id = await sendText(c.phone as string, msg.body);
  await db().from("whatsapp_contacts").update({ last_sent_at: now.toISOString(), last_sent_key: msg.key, updated_at: now.toISOString() }).eq("user_id", userId);
  await logEvent({ userId, actor: "agent:whatsapp", action: "whatsapp.sent", channel: "whatsapp", context: { kind: "followup", key: msg.key, id } }).catch(() => "");
  return { status: "sent", key: msg.key };
}
