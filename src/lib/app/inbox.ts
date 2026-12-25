import "server-only";
import type { Auth } from "@/lib/app/http";
import { askAbout, decisionOf, type DecisionRow } from "@/lib/app/decide";
import { appsBehind, brief, schoolBook, sentence, type Book, type School, isId } from "@/lib/app/shared";
import { lookOf } from "@/lib/app/looks";
import { sharedMail } from "@/lib/mail-trust";
import { ELSEWHERE, WAITING } from "@/lib/followups";
import { admin } from "@/lib/supabase/admin";
import { gmailConfigured } from "@/lib/gmail";
import { billingState, FUNDING_PURPOSES } from "@/lib/billing";
import { CREDITS } from "@/lib/credit-prices";
import { applicationPlatform, hostOfUrl, openHosting, sameSite, siteOf } from "@/lib/site-trust";
import { USER_UNDO_SECONDS } from "@/lib/outbox";

// every email with a school, one conversation per school, and the updates list. a draft never goes until they send it

type Msg = {
  id: string;
  direction: "in" | "out";
  subject: string | null;
  body: string | null;
  summary: string | null;
  status: string;
  to_email: string | null;
  from_email: string | null;
  from_name: string | null;
  purpose: string | null;
  action_needed: string | null;
  due_date: string | null;
  read_at: string | null;
  send_after: string | null;
  sent_at: string | null;
  created_at: string;
  last_error: string | null;
};
type Raw = {
  id: string;
  subject: string | null;
  application_id: string | null;
  contacts: { email: string | null; name: string | null } | null;
  applications: { status: string; programs: { name: string; schools: { id: string; name: string; city: string | null; country: string | null } } | null } | null;
  messages: Msg[] | null;
};
const COLS = "id, subject, application_id, contacts(email, name), applications(status, programs(name, schools(id, name, city, country))), messages(id, direction, subject, body, summary, status, to_email, from_email, from_name, purpose, action_needed, due_date, read_at, send_after, sent_at, created_at, last_error)";

const when = (m: Msg) => m.sent_at ?? m.created_at;
const DRAFT = ["draft", "pending_approval", "failed"];

type Talk = { key: string; threads: string[]; reply: string; school: School | null; name: string; applicationId: string | null; contact: string | null; messages: Msg[] };

const at = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();
const hostAt = (email: string | null | undefined) => at(email).split("@")[1] ?? "";
// a university's own address, in whichever country: utoronto.ca can't be told from a shop's, but .edu and .ac.uk can
const CAMPUS = /\.(edu|ac)(\.[a-z]{2})?$/;
const PERSONAL = /^(reference_|sponsor_)/; // letters to somebody they know, whatever address that person writes from

// who a conversation is with. its application says. without one: somebody they told us about, the school of theirs that
// the address belongs to, the name on the email, and only then the address itself
export function withWhom(t: { school: School | null; contact: { email: string | null; name: string | null } | null; messages: Pick<Msg, "direction" | "purpose" | "to_email" | "from_email" | "from_name">[] }, book: Pick<Book, "at">, people: Map<string, string>): { school: School | null; name: string } {
  if (t.school) return { school: t.school, name: t.school.name.split(",")[0].trim() };
  const last = [...t.messages].reverse().find((m) => m.direction === "in");
  const email = at(t.contact?.email ?? last?.from_email ?? t.messages.find((m) => m.to_email)?.to_email);
  const known = people.get(email);
  if (known) return { school: null, name: known };
  const school = t.messages.some((m) => PERSONAL.test(m.purpose ?? "")) ? null : book.at(email);
  if (school) return { school, name: school.name.split(",")[0].trim() };
  const host = hostAt(email);
  const said = (t.contact?.name ?? last?.from_name ?? "").replace(/\s+via\s.+$/i, "").replace(/^["'\s]+|["'\s]+$/g, "");
  const name = said && !said.includes("@") ? said : !host ? "A school" : sharedMail(host) ? email : siteOf(host);
  return { school: CAMPUS.test(host) && !t.messages.some((m) => PERSONAL.test(m.purpose ?? "")) ? { id: siteOf(host), name, short: name, city: null, country: null, look: lookOf(siteOf(host)) } : null, name };
}

async function talks({ sb, user }: Auth): Promise<Talk[]> {
  const [book, res] = await Promise.all([schoolBook(sb), sb.from("threads").select(COLS).order("created_at", { ascending: false }).limit(300)]);
  // the people they told us about, by address: only when some conversation has no application to say who it's with
  const people = new Map<string, string>();
  if (((res.data ?? []) as unknown as Raw[]).some((t) => !t.applications?.programs?.schools)) {
    const [refs, givers] = await Promise.all([sb.from("recommenders").select("name, email").limit(100), admin().from("sponsor_contacts").select("name, email").eq("user_id", user.id).limit(100)]);
    for (const p of [...(refs.data ?? []), ...(givers.data ?? [])] as { name: string | null; email: string | null }[]) if (p.name?.trim() && p.email) people.set(at(p.email), p.name.trim());
  }
  const by = new Map<string, Talk>();
  for (const t of (res.data ?? []) as unknown as Raw[]) {
    const messages = (t.messages ?? []).filter((m) => m.status !== "cancelled");
    if (!messages.length) continue;
    const raw = t.applications?.programs?.schools ?? null;
    const { school, name } = withWhom({ school: raw ? book.of(raw) : null, contact: t.contacts, messages }, book, people);
    const key = t.application_id ?? (t.contacts ? at(t.contacts.email) || name.toLowerCase() : `thread:${t.id}`);
    const cur = by.get(key);
    if (cur) {
      cur.threads.push(t.id);
      cur.messages.push(...messages);
      cur.contact ??= t.contacts?.email ?? null;
    } else by.set(key, { key, threads: [t.id], reply: t.id, school, name, applicationId: t.application_id, contact: t.contacts?.email ?? null, messages: [...messages] });
  }
  const out = [...by.values()];
  for (const t of out) {
    t.messages.sort((a, b) => when(a).localeCompare(when(b)));
    const last = t.messages[t.messages.length - 1];
    t.reply = ((res.data ?? []) as unknown as Raw[]).find((r) => r.messages?.some((m) => m.id === last.id))?.id ?? t.reply;
  }
  return out.sort((a, b) => when(b.messages[b.messages.length - 1]).localeCompare(when(a.messages[a.messages.length - 1])));
}

// what a letter of theirs is for, when it has no subject to go by
const LETTER: Record<string, string> = {
  fee_waiver: "Asking for the fee to be waived",
  aid_reconsideration: "Asking for more aid",
  assistantship_inquiry: "Asking about assistantships",
  scholarship_inquiry: "Asking about scholarships",
  supervisor_intro: "Introducing you to a supervisor",
  reference_request: "Asking for a reference",
  sponsor_request: "Asking for help with the cost",
  sponsor_followup: "A reminder about helping with the cost",
  deposit_waiver: "Asking for the deposit to be waived",
  payment_plan: "Asking to pay in parts",
  deferral_request: "Asking to start later",
  loci: "Saying you'd still come",
  offer_decline: "Saying no, kindly",
  feedback_request: "Asking what to do better",
  english_letter: "Asking for a letter about your English",
  reply: "Your reply",
};
const subjectOf = (s: string | null) => (s ?? "").replace(/^\s*((re|fw|fwd|aw|sv|tr)\s*:\s*)+/i, "").trim();
const HELLO = /^\s*(dear|hi|hello|good (morning|afternoon|evening)|greetings)\b[^\n,:]{0,60}[,:\n]\s*/i;

// the newest thing worth reading on a conversation's line: what the agents said it means, else its subject, else what it
// opens with once the greeting is past
export const says = (m: Pick<Msg, "direction" | "summary" | "subject" | "purpose" | "body">): string =>
  sentence((m.direction === "in" ? m.summary?.trim() : null) || subjectOf(m.subject) || (m.direction === "out" ? LETTER[m.purpose ?? ""] : null) || brief((m.body ?? "").replace(HELLO, "")) || (m.direction === "in" ? "An email" : "Your email"));

// the line under it: what became of it. a draft and one about to go are said by the app itself, next to their buttons
function became(m: Msg, asks: boolean): string | null {
  if (m.direction === "in") return asks || !m.summary ? null : "You don't need to do anything";
  return m.status === "sent" && m.to_email ? `Sent to ${m.to_email.trim()}` : null;
}

export async function messagesView(auth: Auth) {
  const [all, acct, cords] = await Promise.all([
    talks(auth),
    admin().from("mail_accounts").select("email, status").eq("user_id", auth.user.id).maybeSingle(),
    auth.sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
  ]);
  const items = all.map((t) => {
    const last = t.messages[t.messages.length - 1];
    const sending = t.messages.find((m) => m.direction === "out" && m.status === "scheduled") ?? null;
    const draft = [...t.messages].reverse().find((m) => m.direction === "out" && DRAFT.includes(m.status)) ?? null;
    const ask = [...t.messages].reverse().find((m) => m.direction === "in" && m.action_needed) ?? null;
    const answered = !!ask && t.messages.some((m) => m.direction === "out" && ["sent", "scheduled"].includes(m.status) && when(m) > when(ask));
    const shown = sending ?? (ask && !answered ? ask : last);
    return {
      id: t.threads[0],
      school: t.school,
      name: t.name,
      applicationId: t.applicationId,
      title: says(shown),
      detail: became(shown, !!ask && !answered),
      at: when(shown),
      unread: t.messages.some((m) => m.direction === "in" && !m.read_at),
      count: t.messages.length,
      incoming: last.direction === "in",
      sending: sending ? { id: sending.id, at: sending.send_after, purpose: sending.purpose } : null,
      draft: draft ? { id: draft.id, purpose: draft.purpose, failed: draft.status === "failed" } : null,
      action: ask && !answered ? { text: sentence(ask.action_needed!), due: ask.due_date } : null,
      replies: t.messages.filter((m) => m.direction === "in").length,
    };
  });
  return {
    items,
    counts: { all: items.length, you: items.filter((i) => i.action).length, drafts: items.filter((i) => i.draft).length, replies: items.filter((i) => i.replies).length, sent: all.filter((t) => t.messages.some((m) => m.direction === "out" && m.status === "sent")).length },
    mail: { connected: acct.data?.status === "active", email: (acct.data?.email as string | undefined) ?? null, broken: !!acct.data && acct.data.status !== "active", canSend: gmailConfigured() && acct.data?.status === "active" },
    paused: !!cords.data?.length,
  };
}

const letter = (m: Msg, mine: boolean) => ({
  id: m.id,
  mine,
  from: mine ? null : (m.from_name ?? m.from_email),
  email: mine ? m.to_email : m.from_email,
  subject: m.subject,
  body: (m.body ?? "").trim(),
  meaning: m.summary,
  at: when(m),
  status: m.status,
  sendsAt: m.status === "scheduled" ? m.send_after : null,
  purpose: m.purpose,
  action: m.action_needed ? { text: sentence(m.action_needed), due: m.due_date } : null,
  error: m.status === "failed" ? "This one didn't go. Send it again." : null,
});

type Followup = { id: string; title: string; status: string; event_start: string | null; result_note: string | null };
// where something an email asked for stands. a form that isn't on the school's own site is named by its address, never linked
function noteOn(u: Followup): string | null {
  if (["queued", "working"].includes(u.status)) return "Your agents are on it";
  if (u.status === "skipped") return "You said no";
  if (u.status !== "needs_you") return null;
  if (u.result_note === WAITING) return "Waits for your yes";
  return u.result_note?.startsWith(ELSEWHERE) ? `Opens on ${u.result_note.slice(ELSEWHERE.length).split(",")[0]}, not the school's own site. Look before you use it` : "Yours to finish, from their email";
}

// one conversation, by any of its threads
export async function threadView(auth: Auth, id: string) {
  if (!isId(id)) return null;
  const [all, acct] = await Promise.all([talks(auth), admin().from("mail_accounts").select("status").eq("user_id", auth.user.id).maybeSingle()]);
  const t = all.find((x) => x.threads.includes(id));
  if (!t) return null;
  const [app, ups, done, open] = t.applicationId
    ? await Promise.all([
        auth.sb.from("applications").select("id, status, target_deadline, programs(name)").eq("id", t.applicationId).maybeSingle(),
        auth.sb.from("followups").select("id, title, status, event_start, result_note").eq("application_id", t.applicationId).order("created_at", { ascending: false }).limit(5),
        auth.sb.from("events").select("id, action, created_at").eq("application_id", t.applicationId).in("action", ["runner.submitted", "fee_waiver.granted", "fee_waiver.denied", "application.admitted", "application.rejected"]).order("created_at", { ascending: false }).limit(5),
        auth.sb.from("approvals").select("id, title, kind, summary, payload, urgency, application_id").eq("application_id", t.applicationId).eq("status", "pending").order("urgency", { ascending: false }).limit(12),
      ])
    : [null, null, null, null];
  // what the agents ask about these emails: is this really what they decided, may we fill in this form
  const questions = ((open?.data ?? []) as DecisionRow[]).filter((d) => (d.payload?.thread ? t.threads.includes(d.payload.thread) : d.kind === "fill_form"));
  const DID: Record<string, string> = { "runner.submitted": "Finished the form and sent it", "fee_waiver.granted": "Noted the waived fee on your application", "fee_waiver.denied": "Noted that the fee stays", "application.admitted": "Added the offer to your list", "application.rejected": "Closed the application" };
  return {
    id: t.threads[0],
    replyTo: t.reply,
    threads: t.threads,
    school: t.school,
    name: t.name,
    contact: t.contact ?? [...t.messages].reverse().find((m) => m.direction === "in")?.from_email ?? null,
    application: app?.data ? { id: app.data.id as string, status: app.data.status as string, programme: (app.data.programs as unknown as { name: string }).name.split(" (")[0], deadline: app.data.target_deadline as string | null } : null,
    canSend: gmailConfigured() && acct.data?.status === "active",
    messages: t.messages.map((m) => letter(m, m.direction === "out")),
    dates: ((ups?.data ?? []) as Followup[]).map((u) => ({ title: u.title, at: u.event_start, done: u.status === "done", note: noteOn(u) })),
    asks: questions.map((d) => askAbout(decisionOf(d, t.school))),
    did: ((done?.data ?? []) as { id: string; action: string; created_at: string }[]).map((e) => ({ id: String(e.id), text: DID[e.action], at: e.created_at })),
  };
}

// is this address on the school's own site? only then does a letter say "their official address"
export function officialAt(email: string | null | undefined, website: string | null | undefined): boolean {
  const host = (email ?? "").trim().toLowerCase().split("@")[1] ?? "";
  return !!host && !openHosting(host) && !applicationPlatform(host) && sameSite(host, hostOfUrl(website ?? ""));
}

const like = (s: string) => s.replace(/[\\%_]/g, "\\$&"); // an address as it is, whatever its capitals
type Person = { name: string; relationship: string | null; title?: string | null; role?: string | null; organization: string | null };
const RELATION: Record<string, string> = { manager: "Your manager", employer: "Your employer", former_boss: "A former boss", mentor: "Your mentor" };
// who somebody they know is to them, in a line: "Your manager at Marketlane"
export function whoTheyAre(p: Person | null): string | null {
  if (!p) return null;
  if (p.relationship && RELATION[p.relationship]) return p.organization ? `${RELATION[p.relationship]} at ${p.organization}` : RELATION[p.relationship];
  const said = p.relationship && p.relationship !== "other" ? sentence(p.relationship) : null;
  return said ?? ([p.title ?? p.role, p.organization].filter(Boolean).join(", ") || null);
}

// one letter waiting to be read and sent
export async function draftView(auth: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await auth.sb.from("messages").select("id, thread_id, direction, subject, body, summary, status, to_email, purpose, send_after, sent_at, created_at, last_error, paid_at, approved_by_user_at").eq("id", id).maybeSingle();
  if (!data || data.direction !== "out") return null;
  const to = ((data.to_email as string | null) ?? "").trim().toLowerCase();
  const purpose = (data.purpose as string | null) ?? "";
  // sent by the agents on a wait the applicant set, or on the applicant's own tap a moment ago
  const going = data.status === "scheduled", byAgents = going && !data.approved_by_user_at;
  const none = Promise.resolve({ data: null });
  // asking for money uses a credit, once: said before it's sent, not after
  const asks = DRAFT.includes(data.status as string) && FUNDING_PURPOSES.includes(data.purpose as string) && !data.paid_at;
  const [all, acct, bill, at, known, wait] = await Promise.all([
    talks(auth),
    admin().from("mail_accounts").select("status").eq("user_id", auth.user.id).maybeSingle(),
    asks ? billingState(auth.user.id) : null,
    auth.sb.from("threads").select("applications(programs(schools(website)))").eq("id", data.thread_id).maybeSingle(),
    !to ? none : purpose === "reference_request" ? auth.sb.from("recommenders").select("name, relationship, title, organization").ilike("email", like(to)).limit(1).maybeSingle() : purpose.startsWith("sponsor_") ? admin().from("sponsor_contacts").select("name, relationship, role, organization").eq("user_id", auth.user.id).ilike("email", like(to)).limit(1).maybeSingle() : none,
    byAgents ? auth.sb.from("grants").select("undo_seconds").eq("capability", "email.new_contact").maybeSingle() : none,
  ]);
  const site = (at.data as unknown as { applications: { programs: { schools: { website: string | null } | null } | null } | null } | null)?.applications?.programs?.schools?.website;
  const t = all.find((x) => x.threads.includes(data.thread_id as string)) ?? null;
  return { ...letter(data as unknown as Msg, true), thread: data.thread_id as string, school: t?.school ?? null, name: t?.name ?? null, applicationId: t?.applicationId ?? null, editable: DRAFT.includes(data.status as string), canSend: gmailConfigured() && acct.data?.status === "active", credits: bill && !bill.exempt && bill.bonusRequests < 1 ? CREDITS.request : 0, official: officialAt(to, site), about: whoTheyAre(known.data as Person | null), byAgents, waits: going ? (byAgents ? ((wait.data as { undo_seconds: number | null } | null)?.undo_seconds ?? 600) : USER_UNDO_SECONDS) : null };
}

// what's new, newest first
// what a notice is about, for its picture. the table only keeps a broad kind (setup, reminder, info): its key says more
const ABOUT: [RegExp, string][] = [
  [/^waiver:/, "waiver"],
  [/^(payment|pay|payreq|paynudge|credits|refund|unlock|trip-pay):/, "payment"],
  [/^(doc|proof|pack|visa-doc|visa-pack|admission-letter):/, "document"],
  [/^weekly:/, "report"],
  [/^(shortlist|shortlist-ready|funding-recheck|sponsor-ideas|admit-awards):/, "shortlist"],
  [/^(visa-|us-visa:|trip-|fare|move:|moving:|city-|career:|offer-accepted:)/, "move"],
  [/^(referral|group):/, "invite"],
  [/^(reply|decision|decide|answer|draft|send|sponsor-reply|followup|followup-done|followup-help):/, "reply"],
];
export const aboutNotice = (key: string | null | undefined, kind: string): string => ABOUT.find(([re]) => re.test(`${key ?? ""}:`))?.[1] ?? kind;

export async function updatesView({ sb, user }: Auth) {
  const [book, rows, apps] = await Promise.all([
    schoolBook(sb),
    sb.from("notifications").select("id, kind, dedupe_key, title, body, href, action_label, urgent, created_at, read_at").is("resolved_at", null).order("created_at", { ascending: false }).limit(60),
    sb.from("applications").select("id, programs(schools(id, name, city, country))").limit(300),
  ]);
  const schools = new Map(((apps.data ?? []) as unknown as { id: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } } | null }[]).flatMap((a) => (a.programs ? [[a.id, book.of(a.programs.schools)] as const] : [])));
  const about = await appsBehind(sb, user.id, (rows.data ?? []).map((n) => n.href as string | null));
  return {
    items: (rows.data ?? []).map((n) => ({
      id: n.id as string,
      kind: aboutNotice(n.dedupe_key as string | null, n.kind as string),
      title: n.title as string,
      body: (n.body as string | null) || null,
      href: (n.href as string | null) ?? null,
      action: (n.action_label as string | null) ?? null,
      urgent: !!n.urgent,
      at: n.created_at as string,
      read: !!n.read_at,
      school: schools.get(about.get((n.href as string | null) ?? "") ?? "") ?? null,
    })),
  };
}
