import "server-only";
import type { Auth } from "@/lib/app/http";
import { askAbout, decisionOf, type DecisionRow } from "@/lib/app/decide";
import { appsBehind, schoolBook, sentence, type School, isId } from "@/lib/app/shared";
import { ELSEWHERE, WAITING } from "@/lib/followups";
import { admin } from "@/lib/supabase/admin";
import { gmailConfigured } from "@/lib/gmail";
import { billingState, FUNDING_PURPOSES } from "@/lib/billing";
import { CREDITS } from "@/lib/credit-prices";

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

async function talks({ sb }: Auth): Promise<Talk[]> {
  const [book, res] = await Promise.all([schoolBook(sb), sb.from("threads").select(COLS).order("created_at", { ascending: false }).limit(300)]);
  const by = new Map<string, Talk>();
  for (const t of (res.data ?? []) as unknown as Raw[]) {
    const messages = (t.messages ?? []).filter((m) => m.status !== "cancelled");
    if (!messages.length) continue;
    const raw = t.applications?.programs?.schools ?? null;
    const name = raw?.name ?? t.contacts?.name ?? t.contacts?.email?.split("@")[1] ?? messages.find((m) => m.to_email)?.to_email ?? "A school";
    const key = t.application_id ?? (t.contacts ? name.toLowerCase() : `thread:${t.id}`);
    const cur = by.get(key);
    if (cur) {
      cur.threads.push(t.id);
      cur.messages.push(...messages);
      cur.contact ??= t.contacts?.email ?? null;
    } else by.set(key, { key, threads: [t.id], reply: t.id, school: raw ? book.of(raw) : null, name, applicationId: t.application_id, contact: t.contacts?.email ?? null, messages: [...messages] });
  }
  const out = [...by.values()];
  for (const t of out) {
    t.messages.sort((a, b) => when(a).localeCompare(when(b)));
    const last = t.messages[t.messages.length - 1];
    t.reply = ((res.data ?? []) as unknown as Raw[]).find((r) => r.messages?.some((m) => m.id === last.id))?.id ?? t.reply;
  }
  return out.sort((a, b) => when(b.messages[b.messages.length - 1]).localeCompare(when(a.messages[a.messages.length - 1])));
}

// the newest thing worth reading on a conversation's line: what the agents said it means, else its subject
const says = (m: Msg) => sentence((m.summary || m.subject || (m.body ?? "").replace(/\s+/g, " ").slice(0, 120) || "An email").trim());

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
      name: t.school?.name ?? t.name,
      applicationId: t.applicationId,
      title: says(shown),
      detail: shown.direction === "in" ? (shown.summary && shown.subject ? shown.subject : null) : shown.to_email,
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
    name: t.school?.name ?? t.name,
    contact: t.contact ?? [...t.messages].reverse().find((m) => m.direction === "in")?.from_email ?? null,
    application: app?.data ? { id: app.data.id as string, status: app.data.status as string, programme: (app.data.programs as unknown as { name: string }).name.split(" (")[0], deadline: app.data.target_deadline as string | null } : null,
    canSend: gmailConfigured() && acct.data?.status === "active",
    messages: t.messages.map((m) => letter(m, m.direction === "out")),
    dates: ((ups?.data ?? []) as Followup[]).map((u) => ({ title: u.title, at: u.event_start, done: u.status === "done", note: noteOn(u) })),
    asks: questions.map((d) => askAbout(decisionOf(d, t.school))),
    did: ((done?.data ?? []) as { id: string; action: string; created_at: string }[]).map((e) => ({ id: String(e.id), text: DID[e.action], at: e.created_at })),
  };
}

// one letter waiting to be read and sent
export async function draftView(auth: Auth, id: string) {
  if (!isId(id)) return null;
  const { data } = await auth.sb.from("messages").select("id, thread_id, direction, subject, body, summary, status, to_email, purpose, send_after, sent_at, created_at, last_error, paid_at").eq("id", id).maybeSingle();
  if (!data || data.direction !== "out") return null;
  // asking for money uses a credit, once: said before it's sent, not after
  const asks = DRAFT.includes(data.status as string) && FUNDING_PURPOSES.includes(data.purpose as string) && !data.paid_at;
  const [all, acct, bill] = await Promise.all([talks(auth), admin().from("mail_accounts").select("status").eq("user_id", auth.user.id).maybeSingle(), asks ? billingState(auth.user.id) : null]);
  const t = all.find((x) => x.threads.includes(data.thread_id as string)) ?? null;
  return { ...letter(data as unknown as Msg, true), thread: data.thread_id as string, school: t?.school ?? null, name: t?.school?.name ?? t?.name ?? null, applicationId: t?.applicationId ?? null, editable: DRAFT.includes(data.status as string), canSend: gmailConfigured() && acct.data?.status === "active", credits: bill && !bill.exempt && bill.bonusRequests < 1 ? CREDITS.request : 0 };
}

// what's new, newest first
export async function updatesView({ sb, user }: Auth) {
  const [book, rows, apps] = await Promise.all([
    schoolBook(sb),
    sb.from("notifications").select("id, kind, title, body, href, action_label, urgent, created_at, read_at").is("resolved_at", null).order("created_at", { ascending: false }).limit(60),
    sb.from("applications").select("id, programs(schools(id, name, city, country))").limit(300),
  ]);
  const schools = new Map(((apps.data ?? []) as unknown as { id: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } } | null }[]).flatMap((a) => (a.programs ? [[a.id, book.of(a.programs.schools)] as const] : [])));
  const about = await appsBehind(sb, user.id, (rows.data ?? []).map((n) => n.href as string | null));
  return {
    items: (rows.data ?? []).map((n) => ({
      id: n.id as string,
      kind: n.kind as string,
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
