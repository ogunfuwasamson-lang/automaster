import "server-only";
import { randomUUID } from "node:crypto";
import * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { enqueue } from "@/lib/queue";
import { MAIL_AGENT } from "@/lib/mail-batch";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { sendInvite } from "@/lib/calendar";
import { htmlToText } from "@/lib/mail-text";
import { landing } from "@/lib/net-guard";
import { decideAt } from "@/lib/decision-words";
import { leftOut } from "@/lib/left-out";
import { hostOfUrl, mayFillAt, siteOf } from "@/lib/site-trust";
import { schoolSites } from "@/lib/school-sites";

// the follow-up engine. a school's email often asks for something the agents can simply do: register for the
// webinar (which unlocks the fee waiver), claim the waiver through a form, fill a short form, book an interview
// slot. this reads each school email for those, asks the applicant, and on their yes opens the link and does it; puts
// events in the calendar, keeps reminding, and tells the applicant through Ivyward AI. works the same for every
// applicant.
//
// nothing in an email is filled in on the email's say-so. The applicant is asked first and shown the site's address
// (askToFill); the agents only ever fill on the school's own site or an application system only schools can use; and
// they stop if the page moves to a site the applicant wasn't asked about. A form anywhere else is the applicant's to open

export const FOLLOWUP_KINDS = ["register_event", "claim_fee_waiver", "fill_form", "upload_document", "book_interview", "event", "other"] as const;

const Found = z.object({
  actions: z.array(
    z.object({
      kind: z.enum(FOLLOWUP_KINDS),
      title: z.string(), // short: "Brandeis graduate admissions webinar"
      link: z.number(), // index into the link list, -1 when there's no link
      act_online: z.boolean(), // the agents can do it by opening the link and filling a form
      event_start: z.string(), // local date and time "YYYY-MM-DDTHH:MM", or ""
      timezone: z.string(), // IANA zone of event_start ("America/New_York"), or ""
      duration_minutes: z.number(),
      deadline: z.string(), // YYYY-MM-DD or ""
      why: z.string(), // one sentence on why it matters to the applicant
      unlocks: z.enum(["fee_waiver", "scholarship", "interview", "admission", "none"]),
    }),
  ),
});

const SYSTEM = `you read one email a university sent an applicant and list the concrete things in it the applicant should act on.
for each one:
- kind: register_event (a webinar, info session, open day or chat that needs registering), claim_fee_waiver (a form or link to request or claim an application fee waiver), fill_form (any other form to complete online), upload_document, book_interview (pick an interview slot), event (an event with a date that needs no registration), other.
- link: the number of the link that does it (from the numbered list), or -1.
- act_online: true when the agents can do it themselves by opening that link and filling in a standard form with the applicant's details (registration, rsvp, a waiver request form, a slot booking). false for anything needing the applicant's judgement or documents they must create, or payment.
- event_start + timezone: when the event happens, as written (convert "12pm ET" to 12:00 and America/New_York; "GMT" to Etc/GMT). "" if none.
- duration_minutes: as stated, else 60.
- deadline: the date by which to act, if stated.
- why: one sentence on why it matters for this applicant, especially what it unlocks (e.g. "attending unlocks the application fee waiver").
- unlocks: what acting gets them.
skip pure marketing with no action, unsubscribe/social links, and anything already done. an empty list is fine.`;

type Mail = { from: string; subject: string; text: string; html: string; at: number };

// numbered links from the email, with their text, for the model to point at
export function mailLinks(m: Pick<Mail, "html" | "text">): { text: string; url: string }[] {
  const out: { text: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const a of (m.html ?? "").matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = a[1].replace(/&amp;/g, "&").trim();
    const text = htmlToText(a[2]).replace(/\s+/g, " ").trim().slice(0, 100);
    if (!/^https?:/i.test(url) || seen.has(url) || /unsubscribe|preferences|facebook|twitter|instagram|linkedin|youtube|tiktok|x\.com\/|privacy/i.test(`${url} ${text}`)) continue;
    seen.add(url);
    out.push({ text: text || url.slice(0, 60), url });
  }
  for (const u of (m.text ?? "").matchAll(/https?:\/\/[^\s<>)"']+/g)) {
    const url = u[0].replace(/[.,;]+$/, "");
    if (seen.has(url) || /unsubscribe|facebook|twitter|instagram|linkedin|youtube/i.test(url)) continue;
    seen.add(url);
    out.push({ text: url.slice(0, 60), url });
  }
  return out.slice(0, 40);
}

// "2026-11-05T12:00" in America/New_York -> the UTC instant
export function zonedToUtc(local: string, tz: string): Date | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (!tz) return new Date(guess);
  try {
    // what the zone's wall clock reads at `guess`, and the difference from what we wanted
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    return new Date(guess - (wall - guess));
  } catch {
    return new Date(guess);
  }
}

type Whose = { applicationId: string | null; school: string | null; messageId: string | null; sites?: string[] };
// how many things to do an email had in it
export const findFollowups = async (userId: string, mail: Mail, ctx: Whose, jobId?: string): Promise<number> => (await followupsIn(userId, mail, ctx, jobId)).length;

// the same, each with what will be done about it: for whoever handed the email over and is waiting to hear
export async function followupsIn(userId: string, mail: Mail, ctx: Whose, jobId?: string): Promise<Made[]> {
  const links = mailLinks(mail);
  const body = mail.html ? htmlToText(mail.html) : mail.text;
  const { output } = await runStructured({
    userId,
    agent: "inbox",
    jobId,
    promptVersion: "followups-v1",
    tier: "cheap",
    system: SYSTEM,
    prompt: `today: ${new Date().toISOString().slice(0, 10)}\nschool: ${ctx.school ?? "unknown"}\nfrom: ${mail.from}\nsubject: ${mail.subject}\n\n${body.slice(0, 6000)}\n\nlinks:\n${links.map((l, i) => `[${i}] ${l.text} -> ${l.url.slice(0, 160)}`).join("\n") || "(none)"}`,
    schema: Found,
    maxTokens: 1200,
  });
  const made: Made[] = [];
  for (const a of output.actions.slice(0, 5)) {
    const url = a.link >= 0 && a.link < links.length ? links[a.link].url : null;
    const start = a.event_start ? zonedToUtc(a.event_start, a.timezone) : null;
    const one = await createFollowup(userId, {
      kind: a.kind,
      title: a.title.slice(0, 200),
      url,
      act: a.act_online && !!url && a.kind !== "event" && a.kind !== "upload_document",
      start: start && start.getTime() > Date.now() - 3600_000 ? start : null,
      minutes: Math.min(Math.max(a.duration_minutes || 60, 15), 480),
      deadline: /^\d{4}-\d{2}-\d{2}$/.test(a.deadline) ? a.deadline : null,
      why: a.why.slice(0, 300),
      unlocks: a.unlocks === "none" ? "" : a.unlocks,
      school: ctx.school,
      applicationId: ctx.applicationId,
      messageId: ctx.messageId,
      sites: ctx.sites,
    }).catch(() => null);
    if (one) made.push(one);
  }
  return made;
}

// the school an application is for, by its name
export async function schoolOf(userId: string, applicationId: string | null | undefined): Promise<string | null> {
  if (!applicationId) return null;
  const { data } = await admin().from("applications").select("programs(schools(name))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  return (data?.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? null;
}

// a school's email the applicant handed over themselves, as mail
export const handedOver = (school: string | null, subject: string, text: string, at: number): Mail => ({ from: school ?? "a school (pasted)", subject, text, html: "", at });

// one that couldn't be read when they handed it over: the agents were out, or the reading failed. it's read now, and
// they hear either way, because they were told they would
export async function readPasted(userId: string, mailId: string, jobId?: string): Promise<{ found: number } | { skipped: string }> {
  const { data: m } = await admin().from("pasted_mail").select("id, subject, body, application_id, created_at").eq("id", mailId).eq("user_id", userId).maybeSingle();
  if (!m) return { skipped: "the email is gone" };
  const applicationId = (m.application_id as string | null) ?? null;
  const school = await schoolOf(userId, applicationId);
  const made = await followupsIn(userId, handedOver(school, (m.subject as string | null) ?? "", m.body as string, Date.parse(m.created_at as string)), { applicationId, school, messageId: null }, jobId);
  if (!made.length)
    await notify({ userId, key: `pasted:${mailId}`, kind: "followup", title: `Nothing to do in ${school ? `${school}'s email` : "the email you shared"}`, body: "Your agents read it. It's kept, in case a form asks for something in it.", href: applicationId ? `/applications/${applicationId}` : "/messages", actionLabel: "See it" });
  return { found: made.length };
}

export interface NewFollowup {
  kind: (typeof FOLLOWUP_KINDS)[number];
  title: string;
  url: string | null;
  act: boolean;
  start: Date | null;
  minutes: number;
  deadline: string | null;
  why: string;
  unlocks: string;
  school: string | null;
  applicationId: string | null;
  messageId: string | null;
  sites?: string[]; // the school's own sites known from elsewhere: the domain a confirmed email came from
}

// one thing an email asked for, once it's written down
export type Made = {
  id: string;
  kind: (typeof FOLLOWUP_KINDS)[number];
  title: string;
  why: string;
  start: string | null; // when it happens
  minutes: number;
  deadline: string | null;
  site: string | null; // where its form opens
  ask: string | null; // the question waiting for a yes: the agents do it the moment it's given
  url: string | null; // for them to open themselves, on the school's own site only
  calendar: boolean; // an invitation is already on its way to their calendar
};

export type FollowupRow = { id: string; user_id?: string; application_id: string | null; kind: string; title: string; url: string | null; school: string | null; why: string | null };
// what the applicant said yes to, kept with the follow-up: the site, and when
export type FormOk = { site: string; at: string };
const KIND = "fill_form";
// how a form the agents won't fill in is marked: its link is never repeated in our own messages
export const ELSEWHERE = "opens on ";
export const WAITING = "waiting for your yes";

// ask before filling in a form from an email: what it is, whose it is, and the address it opens on
export async function askToFill(userId: string, f: FollowupRow): Promise<string | null> {
  const db = admin();
  const site = siteOf(hostOfUrl(f.url));
  if (!f.url || !site) return null;
  const { data: open } = await db.from("approvals").select("id, payload").eq("user_id", userId).eq("kind", KIND).eq("status", "pending");
  const asked = (open ?? []).find((a) => (a.payload as { followupId?: string }).followupId === f.id && (a.payload as { site?: string }).site === site);
  if (asked) return asked.id as string;
  const school = f.school ?? "a school";
  const asks = f.kind === "register_event" ? "Register you for" : f.kind === "claim_fee_waiver" ? "Fill in the fee waiver form" : f.kind === "book_interview" ? "Book your slot for" : "Fill in this form for you";
  const { data } = await db.from("approvals").insert({
    user_id: userId,
    kind: KIND,
    title: `${asks}: ${f.title}?`.slice(0, 200),
    summary: `From an email by ${school}. It opens on ${hostOfUrl(f.url)}. If you say yes, the agents fill it in there with your name and contact details and, if it asks, your studies and documents.${f.why ? ` ${f.why}` : ""}`.slice(0, 600),
    payload: { followupId: f.id, site, link: f.url, linkLabel: "Look at the form first", what: f.kind, name: f.title, why: f.why || null },
    application_id: f.application_id,
    urgency: f.kind === "claim_fee_waiver" || f.kind === "book_interview" ? 9 : 7,
    created_by: "agent:inbox",
  }).select("id").single();
  return (data?.id as string | undefined) ?? null;
}

// the applicant's answer
export async function answerFill(userId: string, payload: { followupId?: string; site?: string }, yes: boolean): Promise<boolean> {
  const db = admin();
  if (!payload.followupId || !payload.site) return false;
  const { data: f } = await db.from("followups").select("id, url, status, state").eq("id", payload.followupId).eq("user_id", userId).maybeSingle();
  if (!f || f.status === "done") return false;
  const now = new Date().toISOString();
  if (!yes) {
    await db.from("followups").update({ status: "skipped", result_note: "you said no", updated_at: now }).eq("id", f.id);
    return true;
  }
  const ok: FormOk = { site: payload.site, at: now };
  await db.from("followups").update({ status: "queued", result_note: null, state: { ...((f.state as object) ?? {}), ok, runs: 0 }, updated_at: now }).eq("id", f.id);
  await enqueue({ userId, agent: "runner", task: "followup", payload: { followupId: f.id }, idempotencyKey: `followup:${f.id}:${now}` });
  return true;
}

// record one follow-up and set everything in motion: the browser job, the calendar invite, the reminders, the
// notice, and a line from Ivyward AI in the chat
export async function createFollowup(userId: string, f: NewFollowup): Promise<Made | null> {
  const db = admin();
  // a form the agents could do: where the link really leads, and whether that's a site they may fill in on
  const url = f.act && f.url ? await landing(f.url).catch(() => f.url) : f.url;
  const where = hostOfUrl(url);
  const sites = [...(await schoolSites(userId, f.applicationId)), ...(f.sites ?? [])];
  const own = !!url && mayFillAt(url, sites) && !leftOut([url, ...sites]);
  const may = f.act && own;
  const { data: row, error } = await db
    .from("followups")
    .insert({
      user_id: userId,
      application_id: f.applicationId,
      message_id: f.messageId,
      kind: f.kind,
      title: f.title,
      url,
      school: f.school,
      why: f.why,
      unlocks: f.unlocks,
      event_start: f.start?.toISOString() ?? null,
      event_end: f.start ? new Date(f.start.getTime() + f.minutes * 60_000).toISOString() : null,
      deadline: f.deadline,
      status: f.act ? "needs_you" : "done",
      result_note: may ? WAITING : f.act ? `${ELSEWHERE}${where || "another site"}, not the school's own site: yours to fill in` : f.start ? "in your calendar" : null,
    })
    .select("id")
    .single();
  if (error || !row) return null; // already recorded (same link and time), or the table isn't there yet
  const id = row.id as string;

  // the calendar and the reminders
  let calendar = false;
  if (f.start && f.start.getTime() > Date.now()) {
    calendar = await sendInvite(userId, { uid: id, title: f.school && !f.title.toLowerCase().includes(f.school.toLowerCase().split(" ")[0]) ? `${f.school}: ${f.title}` : f.title, start: f.start, end: new Date(f.start.getTime() + f.minutes * 60_000), url: f.act && !may ? null : url, description: f.why }, f.why).catch(() => false);
    if (calendar) await db.from("followups").update({ calendar_sent_at: new Date().toISOString() }).eq("id", id);
    for (const [when, ms] of [["day", 24 * 3600_000], ["hour", 3600_000]] as const) {
      const at = f.start.getTime() - ms;
      if (at > Date.now() + 5 * 60_000) await enqueue({ userId, agent: MAIL_AGENT, task: "remind", payload: { followupId: id, when }, runAt: new Date(at), idempotencyKey: `remind:${id}:${when}` });
    }
  }
  if (f.deadline && !f.start) {
    const at = Date.parse(`${f.deadline}T09:00:00Z`) - 2 * 86_400_000;
    if (at > Date.now()) await enqueue({ userId, agent: MAIL_AGENT, task: "remind", payload: { followupId: id, when: "deadline" }, runAt: new Date(at), idempotencyKey: `remind:${id}:deadline` });
  }

  // the doing waits for the applicant's yes, with the site's address in front of them
  const question = may ? await askToFill(userId, { id, application_id: f.applicationId, kind: f.kind, title: f.title, url, school: f.school, why: f.why }) : null;

  const school = f.school ?? "A school";
  const doing = !f.act ? "" : may ? `Say yes on your dashboard and I'll ${f.kind === "register_event" ? "register you" : f.kind === "claim_fee_waiver" ? "fill in the waiver form" : f.kind === "book_interview" ? "book a slot" : "fill it in"} on ${where}` : `It opens on ${where || "another site"}, which isn't the school's own site, so that one is yours: open it from the email if you were expecting it`;
  const when = f.start ? f.start.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : null;
  const line = [
    `${school} sent: ${f.title}${when ? ` on ${when}` : f.deadline ? `, due ${f.deadline}` : ""}.`,
    f.why,
    doing ? `${doing}.` : "",
    calendar ? "It's in your calendar, and I'll remind you the day before and an hour before." : f.start ? "I'll remind you the day before and an hour before." : "",
    !f.act && !f.start && f.url ? "This one needs you: open the link from your Messages." : "",
  ]
    .filter(Boolean)
    .join(" ");
  await say(userId, line);
  await notify({
    userId,
    key: `followup:${id}`,
    kind: "followup",
    urgent: may || f.unlocks === "fee_waiver" || f.unlocks === "interview",
    title: `${school}: ${f.title}`.slice(0, 160),
    // the address first: it's what a yes is for, and a phone shows only the first lines
    body: (may ? [`${doing.replace(" on your dashboard", "")}.`, f.why] : [f.why, doing ? `${doing}.` : ""]).concat(calendar ? "Added to your calendar." : "").filter(Boolean).join(" "),
    href: may ? (question ? decideAt(question) : "/dashboard") : f.applicationId ? `/applications/${f.applicationId}` : "/messages",
    actionLabel: may ? "Answer" : "See it",
  });
  await logEvent({ userId, actor: "agent:inbox", action: "followup.found", applicationId: f.applicationId, context: { kind: f.kind, title: f.title, act: f.act, site: where, asked: may, start: f.start?.toISOString() ?? null, unlocks: f.unlocks } });
  // a link that isn't the school's own is never handed on, here or in any message of ours
  return { id, kind: f.kind, title: f.title, why: f.why, start: f.start?.toISOString() ?? null, minutes: f.minutes, deadline: f.deadline, site: where || null, ask: question, url: own ? url : null, calendar };
}

// a message from Ivyward AI in the applicant's chat, without them having asked
export async function say(userId: string, content: string) {
  const db = admin();
  const { data: last } = await db.from("interview_turns").select("session_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  await db.from("interview_turns").insert({ user_id: userId, session_id: (last?.session_id as string) ?? randomUUID(), role: "agent", content: content.slice(0, 1500) });
  // on WhatsApp too, while they've written there in the last 24 hours (lib/whatsapp-onboard)
  await import("@/lib/whatsapp-onboard").then((m) => m.mirror(userId, { text: content.slice(0, 1500) })).catch(() => false);
}

// a reminder fires: notify, and email for the ones that matter
export async function remind(userId: string, followupId: string, when: string) {
  const { data: f } = await admin().from("followups").select("title, school, why, url, event_start, deadline, status, application_id, result_note").eq("id", followupId).eq("user_id", userId).maybeSingle();
  if (!f || f.status === "skipped") return { skipped: true };
  const school = f.school ? `${f.school}: ` : "";
  const title = when === "hour" ? `In an hour: ${school}${f.title}` : when === "day" ? `Tomorrow: ${school}${f.title}` : `Due in 2 days: ${school}${f.title}`;
  const link = f.result_note?.startsWith(ELSEWHERE) ? null : f.url;
  await notify({ userId, key: `remind:${followupId}:${when}`, kind: "reminder", urgent: true, title, body: f.why ?? undefined, href: link ?? (f.application_id ? `/applications/${f.application_id}` : "/dashboard"), actionLabel: link ? "Open it" : "See it", email: true });
  await say(userId, `${title}. ${f.why ?? ""}`.trim());
  return { reminded: when };
}
