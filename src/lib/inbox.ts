import "server-only";
import { learnBounce, learnReply, sharedPurpose } from "@/lib/school-memory";
import * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { canReadMail, getMail, mailAccount, recentMail } from "@/lib/gmail";
import { hostRoot } from "@/lib/site-trust";
import { senderAddress, senderDomain, sharedMail } from "@/lib/mail-trust";
import { normalizeUrl } from "@/lib/portal-url";
import { runStructured } from "@/lib/llm";
import { logEvent, recordOutcome } from "@/lib/events";
import { notify } from "@/lib/notify";
import { enqueue } from "@/lib/queue";
import { chunks, every } from "@/lib/paging";
import { LIVE_STATUSES, SPONSOR_WAITING, inboxDue } from "@/lib/inbox-cadence";
import { pushReady } from "@/lib/gmail-push";
import { baseSubject, mailText, parseFrom } from "@/lib/mail-text";
import { findFollowups } from "@/lib/followups";
import { destinationFor } from "@/lib/destinations";
import { admitQuery } from "@/lib/admission-rules";
import { decideAt } from "@/lib/decision-words";
import { replyNotice, type Reply } from "@/lib/reply-notice";

// the inbox watcher: reads new emails from the applicant's schools, works out what each one means,
// and puts anything that needs the applicant in their queue. read-only on gmail: nothing is changed there.

export const KINDS = [
  "decision_admit",
  "decision_reject",
  "decision_waitlist",
  "interview_invite",
  "document_request",
  "action_required",
  "aid_offer",
  "fee_waiver_reply",
  "account_or_verification",
  "submission_receipt",
  "info_or_marketing",
  // after an admission (0041): the school confirms they accepted, the visa document is issued, housing and
  // orientation; from the visa system and visa centres; and replies from people they asked for funding
  "offer_accepted",
  "visa_document",
  "visa_update",
  "visa_refused",
  "housing",
  "orientation",
  "sponsor_reply",
] as const;

const Classified = z.object({
  kind: z.enum(KINDS),
  summary: z.string(),
  action_needed: z.string(),
  due_date: z.string(),
  aid_amount_usd: z.number(),
  // for a reply about an application fee waiver: what the school decided
  waiver: z.enum(["granted", "denied", "unclear", "none"]),
  // for a visa_update: what happened
  visa_event: z.enum(["appointment", "fee_paid", "biometrics", "granted", "passport_ready", "other", "none"]),
  // for a sponsor_reply: their answer, and any amount they pledged (USD, total)
  sponsor_answer: z.enum(["yes", "no", "question", "none"]),
  pledge_usd: z.number(),
});
export type Classified = z.infer<typeof Classified>;

const SYSTEM = `you read one email an applicant received from a university and say what it means for their application.
kinds: decision_admit / decision_reject / decision_waitlist (a final or waitlist decision), interview_invite, document_request (they want a document, score, transcript, reference), action_required (anything else the applicant must do: deposit, form, deadline, payment), aid_offer (scholarship/assistantship/funding offered), fee_waiver_reply, account_or_verification (logins, codes, password resets), submission_receipt (the school confirms the application was SUBMITTED or received as complete; an email that only says an application or account was created, started or saved is account_or_verification, not this), info_or_marketing (newsletters, events, generic info).
summary: one plain sentence. action_needed: what the applicant must do, or "" if nothing. due_date: YYYY-MM-DD if the email gives a deadline, else "". aid_amount_usd: yearly amount in USD if an aid offer states one (convert roughly), else 0.
waiver: for a fee_waiver_reply only: "granted" when the email says the fee is waived or gives a waiver code, "denied" when it refuses, "unclear" when it asks for more or doesn't say; "none" for every other kind.
only decide "decision_*" when the email itself states the decision; "your decision is available in the portal" is action_required (log in to read it).
after an admission: offer_accepted (the school confirms the applicant accepted the offer, received their deposit, or confirmed enrolment), visa_document (the school issued or sent the visa document: I-20, CAS, CoE, letter of acceptance or provincial attestation letter), housing (a housing application, offer or deadline), orientation (orientation, arrival or welcome information).
from a government visa system, a visa fee site or a visa application centre: visa_update, with visa_event: appointment (an appointment booked or rescheduled), fee_paid (a visa or SEVIS fee receipt), biometrics, granted (the visa or permit is approved), passport_ready (the passport is ready to collect), other. visa_refused when the visa or permit is refused. visa_event "none" for every other kind.
from a person the applicant asked for funding (named below as a sponsor): sponsor_reply, with sponsor_answer: yes (they'll support it), no, question (they want to know more or to talk), and pledge_usd: any total amount they offer, in USD roughly, else 0. sponsor_answer "none" and pledge_usd 0 for every other kind.`;

const ACT: Partial<Record<(typeof KINDS)[number], string>> = {
  decision_admit: "admitted",
  decision_reject: "rejected",
  decision_waitlist: "waitlisted",
  interview_invite: "interview",
};

// school email domains for this applicant: program pages, portals, portal logins, and school offices we've written to.
// someone written to at a mail service anyone can use (gmail.com), or as a person rather than a school's office, is
// that one address: a sponsor on Gmail used to make every Gmail sender count as a school (audit, 23 dec 2026)
type Contact = { email: string; school_id: string | null };
export function contactSenders(contacts: Contact[]): { domains: string[]; people: string[] } {
  const domains = new Set<string>();
  const people = new Set<string>();
  for (const c of contacts) {
    const email = c.email.trim().toLowerCase();
    const d = email.split("@")[1];
    if (!d) continue;
    if (c.school_id && !sharedMail(d)) domains.add(hostRoot(d));
    else people.add(email);
  }
  return { domains: [...domains], people: [...people] };
}

async function schoolDomains(userId: string) {
  const db = admin();
  const [{ data: apps }, { data: logins }, { data: contacts }] = await Promise.all([
    db.from("applications").select("id, portal_url, status, programs(url, schools(name))").eq("user_id", userId).not("status", "in", "(researching,dropped)"),
    db.from("portal_accounts").select("portal_host, application_id").eq("user_id", userId),
    db.from("contacts").select("email, school_id").eq("user_id", userId),
  ]);
  const byRoot = new Map<string, { applicationId: string | null; school: string | null }>();
  for (const a of apps ?? []) {
    const p = a.programs as unknown as { url: string | null; schools: { name: string } };
    for (const u of [a.portal_url, p.url]) {
      const n = normalizeUrl(u);
      if (n) byRoot.set(hostRoot(new URL(n).hostname), { applicationId: a.id, school: p.schools.name });
    }
  }
  for (const l of logins ?? []) if (!byRoot.has(hostRoot(l.portal_host))) byRoot.set(hostRoot(l.portal_host), { applicationId: l.application_id, school: null });
  const known = contactSenders((contacts ?? []) as Contact[]);
  for (const d of known.domains) if (!byRoot.has(d)) byRoot.set(d, { applicationId: null, school: null });
  for (const d of [...byRoot.keys()]) if (sharedMail(d)) byRoot.delete(d);
  return { byRoot, people: known.people };
}

// beyond the schools: once an admission has a move plan, the visa system, fee sites and visa centres of the
// destination country (lib/destinations), filed under that application; and the people the applicant asked for
// funding (exact addresses, so a sponsor on gmail.com doesn't bring all of gmail in)
type Who = { applicationId: string | null; school: string | null; who: "school" | "official" | "sponsor"; contactId?: string };
async function watchList(userId: string): Promise<{ byRoot: Map<string, Who>; people: Map<string, Who> }> {
  const db = admin();
  const schools = await schoolDomains(userId);
  const byRoot = new Map<string, Who>([...schools.byRoot].map(([k, v]) => [k, { ...v, who: "school" as const }]));
  const [{ data: plans }, { data: sponsors }] = await Promise.all([
    db.from("move_plans").select("application_id, country").eq("user_id", userId).limit(3),
    db.from("sponsor_contacts").select("id, email, application_id, status").eq("user_id", userId).in("status", ["sent", "followed_up", "replied"]),
  ]);
  for (const p of plans ?? []) for (const d of destinationFor(p.country as string | null).officialSenders) if (!byRoot.has(d)) byRoot.set(d, { applicationId: p.application_id as string, school: null, who: "official" });
  const people = new Map<string, Who>(schools.people.map((e) => [e, { applicationId: null, school: null, who: "school" as const }]));
  for (const c of sponsors ?? []) people.set((c.email as string).toLowerCase(), { applicationId: (c.application_id as string | null) ?? null, school: null, who: "sponsor", contactId: c.id as string });
  return { byRoot, people };
}

// one email, read by the cheap model: what it means for the application
async function classify(userId: string, m: { from: string; subject: string }, text: string, who: Who["who"], jobId?: string): Promise<Classified> {
  const { output } = await runStructured({
    userId,
    agent: "inbox",
    jobId,
    promptVersion: "inbox-v4",
    tier: "cheap",
    system: SYSTEM,
    prompt: `sender is: ${who === "official" ? "a government visa system, fee site or visa centre" : who === "sponsor" ? "a sponsor (someone the applicant asked for funding)" : "a university"}\nfrom: ${m.from}\nsubject: ${m.subject}\n\n${text.slice(0, 5000)}`,
    schema: Classified,
    maxTokens: 500,
  });
  return output;
}

// emails stored before full bodies were kept hold only the one-line summary: fetch the original from gmail,
// keep the summary as the summary, and fill in the email itself and its sender. a few per check.
export async function backfillBodies(userId: string, limit = 15): Promise<number> {
  const db = admin();
  const { data, error } = await db.from("messages").select("id, body, gmail_message_id").eq("user_id", userId).eq("direction", "in").is("summary", null).not("gmail_message_id", "is", null).order("created_at", { ascending: false }).limit(limit);
  if (error) return 0; // before the inbox migration there's nothing to fill
  let n = 0;
  for (const m of data ?? []) {
    const mail = await getMail(userId, m.gmail_message_id as string);
    const text = mail ? mailText(mail) : "";
    const sender = mail ? parseFrom(mail.from) : null;
    // nothing to fetch (deleted from gmail): mark it handled so it isn't retried every check
    await db.from("messages").update({ summary: m.body, ...(text ? { body: text } : {}), ...(sender ? { from_email: sender.email, from_name: sender.name } : {}) }).eq("id", m.id);
    n++;
  }
  return n;
}

export async function checkInbox(userId: string, jobId?: string) {
  if (!(await canReadMail(userId))) return { skipped: "gmail read not connected" };
  await backfillBodies(userId).catch(() => 0);
  const db = admin();
  const { byRoot: domains, people } = await watchList(userId);
  if (!domains.size && !people.size) return { skipped: "no schools yet" };
  const acct = await mailAccount(userId);
  const roots = [...[...domains.keys()].slice(0, 50), ...[...people.keys()].slice(0, 15)];
  // never Spam: what Gmail put there isn't acted on
  const mails = await recentMail(userId, `in:anywhere -in:trash -in:spam newer_than:3d from:(${roots.join(" OR ")})`, 25, async (ids) => {
    const { data } = await db.from("messages").select("gmail_message_id").eq("user_id", userId).in("gmail_message_id", ids);
    return new Set((data ?? []).map((r) => r.gmail_message_id as string));
  });
  let added = 0;
  for (const m of mails) {
    const id = m.id;
    const { count } = await db.from("messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("gmail_message_id", id);
    if (count) continue;
    // the real address, not one typed as the display name; Gmail's own search matches either, so a sender that isn't on
    // the list after all is left alone
    const fromDomain = senderDomain(m.from);
    const match = people.get(senderAddress(m.from)) ?? domains.get(hostRoot(fromDomain));
    if (!match) continue;
    // an address anyone could have written there: the email is kept for the applicant to read, and nothing follows
    // from it by itself (no form, no calendar entry, nothing recorded on the application)
    const proved = m.proved;
    const doubt = proved ? "" : ` We couldn't confirm this email really came from ${match.school ?? fromDomain}: check before you act on it.`;
    const c = await classify(userId, m, mailText(m), match.who, jobId);

    // keep it with the conversation it answers: the gmail thread first, then the same subject for this school,
    // else a new conversation
    const sender = parseFrom(m.from);
    const subject = m.subject.slice(0, 300);
    let threadId: string | null = null;
    if (m.threadId) {
      const { data: t } = await db.from("threads").select("id").eq("user_id", userId).eq("gmail_thread_id", m.threadId).limit(1).maybeSingle();
      threadId = t?.id ?? null;
    }
    if (!threadId && match.applicationId) {
      const { data: ts } = await db.from("threads").select("id, subject").eq("user_id", userId).eq("application_id", match.applicationId).order("created_at", { ascending: false }).limit(20);
      threadId = (ts ?? []).find((t) => t.subject && baseSubject(t.subject) === baseSubject(subject))?.id ?? null;
    }
    if (!threadId) {
      const { data: t } = await db.from("threads").insert({ user_id: userId, application_id: match.applicationId, subject, status: "open", gmail_thread_id: m.threadId }).select("id").single();
      threadId = t!.id as string;
    } else await db.from("threads").update({ status: "open" }).eq("id", threadId);

    const base = { user_id: userId, thread_id: threadId, direction: "in", subject, purpose: c.kind, status: "sent", sent_at: new Date(m.at || Date.now()).toISOString(), gmail_message_id: id, to_email: acct?.email ?? null };
    const full = { ...base, body: mailText(m) || c.summary, summary: c.summary, from_email: sender.email, from_name: sender.name, action_needed: c.action_needed || null, due_date: /^\d{4}-\d{2}-\d{2}$/.test(c.due_date) ? c.due_date : null };
    const { data: ins, error: insErr } = await db.from("messages").insert(full).select("id").single();
    // before the inbox migration runs, the extra columns don't exist: keep the summary as the body
    if (insErr) await db.from("messages").insert({ ...base, body: c.summary });
    // anything in it the agents can act on (register, claim a waiver, fill a form) or put in the calendar
    let found = 0;
    if (proved && match.who !== "sponsor" && !["account_or_verification", "submission_receipt", "decision_reject", "sponsor_reply", "visa_refused"].includes(c.kind)) {
      found = await findFollowups(userId, m, { applicationId: match.applicationId, school: match.school ?? fromDomain, messageId: (ins?.id as string) ?? null, sites: sharedMail(fromDomain) ? [] : [fromDomain] }, jobId).catch(() => 0);
    }
    await logEvent({ userId, actor: "agent:inbox", action: `inbox.${c.kind}`, applicationId: match.applicationId, channel: "email", context: { subject: m.subject, summary: c.summary, from: fromDomain, ...(proved ? {} : { unproved: true }) } });
    added++;

    // shared school memory: which office addresses answer, and how fast; which bounce
    if (proved) await learnFromMail(userId, sender.email, mailText(m), m.at).catch(() => {});

    // replies to emails the agents sent count as outcomes for the learning loop
    if (proved && match.applicationId && ["fee_waiver_reply", "aid_offer"].includes(c.kind)) {
      await recordOutcome({ userId, applicationId: match.applicationId, kind: "proxy", label: `reply:${c.kind}`, source: "inbox" });
    }

    // what the school decided about the fee, and money it offered: recorded on the application so wins can be counted
    if (proved && match.applicationId) await recordMoney(userId, match.applicationId, c, school0(match.school, fromDomain)).catch(() => {});

    const link = acct?.email ? `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(acct.email)}#all/${id}` : null;
    const school = match.school ?? fromDomain;
    let question: string | null = null;
    if (ACT[c.kind] && match.applicationId) {
      // a decision: one tap to record it (an admit then starts the funding agent)
      const { data: q } = await db.from("approvals").insert({
        user_id: userId,
        kind: "record_decision",
        title: `${school}: ${c.kind === "decision_admit" ? "you were admitted" : c.kind === "decision_reject" ? "decision: not admitted" : c.kind === "decision_waitlist" ? "you're on the waitlist" : "interview invitation"}`,
        summary: `${c.summary}${c.action_needed ? ` · to do: ${c.action_needed}` : ""}${c.due_date ? ` · by ${c.due_date}` : ""}${doubt}`,
        payload: { decision: ACT[c.kind], aid_amount_usd: c.aid_amount_usd || 0, link, due: c.due_date || null, thread: threadId, proved },
        application_id: match.applicationId,
        urgency: c.kind === "decision_admit" || c.kind === "interview_invite" ? 9 : 5,
        created_by: "agent:inbox",
      }).select("id").single();
      question = (q?.id as string | undefined) ?? null;
    } else if (["document_request", "action_required", "aid_offer", "fee_waiver_reply"].includes(c.kind) && (c.action_needed || c.kind === "aid_offer")) {
      const { data: q } = await db.from("approvals").insert({
        user_id: userId,
        kind: "school_action",
        title: `${school}: ${c.action_needed || c.summary}`.slice(0, 200),
        summary: `${c.summary}${c.due_date ? ` · by ${c.due_date}` : ""}${doubt}`,
        payload: { kind: c.kind, link, due: c.due_date || null, thread: threadId, proved },
        application_id: match.applicationId,
        urgency: c.due_date ? 8 : 6,
        created_by: "agent:inbox",
      }).select("id").single();
      question = (q?.id as string | undefined) ?? null;
    }
    if (proved && (match.applicationId || match.who === "sponsor")) question = (await afterAdmissionMail(userId, c, match, link, threadId).catch(() => null)) ?? question;
    // one email, one notice: a form found in it has said so already, unless the school has decided
    if (match.who === "school" && (!found || c.kind.startsWith("decision_"))) await tellReply(userId, c, school, { proved, question, thread: threadId! });
  }
  // scam shield (opt-in): emails beyond the applicant's schools that look like the scams aimed at applicants
  await import("@/lib/scam-server").then((x) => x.scamPass(userId, [...domains.keys()], jobId)).catch(() => 0);
  return { read: mails.length, added };
}

// the bell, and their phone within a minute: a school has written (lib/reply-notice has the words)
async function tellReply(userId: string, c: Reply, school: string, at: { proved: boolean; question: string | null; thread: string | null }) {
  // they said yes to the offer already, or are being asked about it: nothing new
  if (c.kind === "offer_accepted" && at.proved && !at.question) return;
  const n = replyNotice(c, school, at.proved);
  if (!n) return;
  await notify({
    userId,
    key: at.question ? `decide:${at.question}` : `reply:${at.thread}:${c.kind}`,
    kind: "followup",
    title: n.title,
    body: n.body,
    href: at.question ? decideAt(at.question) : at.thread ? `/messages?t=${at.thread}` : "/messages",
    actionLabel: n.action,
    urgent: n.urgent,
  }).catch(() => {});
}

// a mark on the move plan (lib/move-plan), by what an email showed: the same event the applicant's own tick writes
async function markMove(userId: string, applicationId: string, step: string) {
  await logEvent({ userId, actor: "agent:inbox", action: "journey.step", applicationId, context: { key: `${applicationId}:${step}`, done: true, auto: true } });
}

// the emails that matter after an admission: an acceptance the school confirmed, the visa document, the visa's
// progress, housing, and replies from sponsors. each moves the plan on by itself or asks the applicant one thing: then
// the question's id comes back
async function afterAdmissionMail(userId: string, c: Classified, match: Who, link: string | null, thread: string | null): Promise<string | null> {
  const db = admin();
  const appId = match.applicationId;
  if (c.kind === "offer_accepted" && appId) {
    const { data: app } = await db.from("applications").select("status").eq("id", appId).maybeSingle();
    if (app?.status === "admitted") {
      const { count } = await db.from("approvals").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "confirm_acceptance").eq("application_id", appId).eq("status", "pending");
      if (!count) {
        const { data: q } = await db.from("approvals").insert({ user_id: userId, kind: "confirm_acceptance", title: `${match.school ?? "Your school"} says you accepted their offer. Is that right?`, summary: `${c.summary} Confirm it and your agents start planning your move.`, payload: { link, thread }, application_id: appId, urgency: 9, created_by: "agent:inbox" }).select("id").single();
        return (q?.id as string | undefined) ?? null;
      }
    } else if (app?.status === "accepted") await markMove(userId, appId, "fees.deposit");
    return null;
  }
  if (c.kind === "visa_document" && appId) {
    await markMove(userId, appId, "visa.docissued");
    await notify({ userId, key: `visa-doc:${appId}`, kind: "info", title: "Your visa document has arrived", body: `${c.summary} Your visa steps are next on your plan.`, href: "/move#visa", actionLabel: "Open your plan", email: true }).catch(() => {});
    return null;
  }
  if (c.kind === "visa_update" && appId) {
    const step = { appointment: "visa.booked", fee_paid: "visa.fee", biometrics: "visa.bio", granted: "visa.granted" }[c.visa_event as string];
    if (step) await markMove(userId, appId, step);
    if (c.visa_event === "granted") {
      await notify({ userId, key: `visa-granted:${appId}`, kind: "info", title: "Your visa is granted", body: "Congratulations. Your agents move on to your flight and your first nights.", href: "/move#travel", actionLabel: "See your travel", email: true }).catch(() => {});
      await enqueue({ userId, agent: "travel", task: "search", payload: { applicationId: appId }, idempotencyKey: `travel-search:${appId}:granted` });
    }
    return null;
  }
  if (c.kind === "visa_refused" && appId) {
    await enqueue({ userId, agent: "visa", task: "refusal", payload: { applicationId: appId, text: c.summary }, idempotencyKey: `visa-refusal:${appId}:${new Date().toISOString().slice(0, 10)}` });
    return null;
  }
  if (c.kind === "housing" && appId && /^\d{4}-\d{2}-\d{2}$/.test(c.due_date)) {
    const { data: app } = await db.from("applications").select("offer_facts").eq("id", appId).maybeSingle();
    const f = (app?.offer_facts ?? {}) as Record<string, unknown>;
    if (!f.housing_deadline) await db.from("applications").update({ offer_facts: { ...f, housing_deadline: c.due_date } }).eq("id", appId);
    return null;
  }
  if (c.kind === "sponsor_reply" && match.contactId) {
    const { recordReply } = await import("@/lib/sponsors");
    await recordReply(userId, match.contactId, { answer: c.sponsor_answer, pledgeUsd: c.pledge_usd, summary: c.summary });
  }
  return null;
}

// a deeper look for one application's decision (the watcher reads the last three days; the decision watch asks
// once a decision is due): the school's decision email from the last four months, recorded the usual way (a
// one-tap approval). true when one was found
export async function findDecisionMail(userId: string, applicationId: string, jobId?: string): Promise<boolean> {
  if (!(await canReadMail(userId))) return false;
  const db = admin();
  const { data: app } = await db.from("applications").select("id, portal_url, programs(url, schools(name, website))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (!app) return false;
  const p = app.programs as unknown as { url: string | null; schools: { name: string; website: string | null } };
  const roots = [...new Set([app.portal_url, p.url, p.schools.website].map((u) => normalizeUrl(u)).filter((u): u is string => !!u).map((u) => hostRoot(new URL(u).hostname)))];
  if (!roots.length) return false;
  const q = `${admitQuery(roots, p.schools.name).replace(/newer_than:\S+/, "").trim()} newer_than:120d`.replace("(admission OR", "(decision OR waitlist OR unfortunately OR admission OR");
  const mails = await recentMail(userId, q, 5).catch(() => []);
  for (const m of mails) {
    // the search also matches emails that only name the school: a decision counts from the school's own address
    if (!m.proved || !roots.includes(hostRoot(senderDomain(m.from)))) continue;
    const c = await classify(userId, m, mailText(m), "school", jobId);
    const decision = ACT[c.kind];
    if (!decision || decision === "interview") continue;
    const { count } = await db.from("approvals").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "record_decision").eq("application_id", applicationId).eq("status", "pending");
    if (count) return true;
    const acct = await mailAccount(userId);
    const { data: q } = await db.from("approvals").insert({
      user_id: userId,
      kind: "record_decision",
      title: `${p.schools.name}: ${c.kind === "decision_admit" ? "you were admitted" : c.kind === "decision_reject" ? "decision: not admitted" : "you're on the waitlist"}`,
      summary: c.summary,
      payload: { decision, aid_amount_usd: c.aid_amount_usd || 0, link: acct?.email ? `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(acct.email)}#all/${m.id}` : null, due: c.due_date || null },
      application_id: applicationId,
      urgency: 9,
      created_by: "agent:inbox",
    }).select("id").single();
    await tellReply(userId, c, p.schools.name, { proved: true, question: (q?.id as string | undefined) ?? null, thread: null });
    await logEvent({ userId, actor: "agent:inbox", action: "decision.found", applicationId, context: { kind: c.kind } });
    return true;
  }
  return false;
}

const school0 = (name: string | null, domain: string) => name ?? domain;

// a waiver granted or refused, or aid offered, written to the application (and the applicant told about a win)
export async function recordMoney(userId: string, applicationId: string, c: { kind: string; waiver?: string; aid_amount_usd?: number; summary: string }, school: string) {
  const db = admin();
  if (c.kind === "fee_waiver_reply" && (c.waiver === "granted" || c.waiver === "denied")) {
    const { data: app } = await db.from("applications").select("programs(app_fee_usd)").eq("id", applicationId).eq("user_id", userId).maybeSingle();
    const fee = (app?.programs as unknown as { app_fee_usd: number | null } | null)?.app_fee_usd ?? null;
    await db.from("applications").update({ fee_waiver_status: c.waiver, fee_waived_usd: c.waiver === "granted" ? fee : null }).eq("id", applicationId).eq("user_id", userId);
    await logEvent({ userId, actor: "agent:inbox", action: `fee_waiver.${c.waiver}`, applicationId, channel: "email", context: { saved_usd: c.waiver === "granted" ? fee : 0 } });
    if (c.waiver === "granted") {
      await notify({ userId, key: `waiver:${applicationId}`, kind: "info", title: `${school} waived your application fee${fee ? `: $${fee} saved` : ""}`, body: c.summary, href: `/applications/${applicationId}`, actionLabel: "Open the application", email: true }).catch(() => {});
    }
  }
  if (c.kind === "aid_offer" && (c.aid_amount_usd ?? 0) > 0) {
    const { data: app } = await db.from("applications").select("aid_offered").eq("id", applicationId).eq("user_id", userId).maybeSingle();
    const cur = (app?.aid_offered ?? null) as { amount_usd?: number } | null;
    // the school's own email is the record until the applicant enters the decision themselves
    if (!cur?.amount_usd) await db.from("applications").update({ aid_offered: { amount_usd: Math.round(c.aid_amount_usd!), note: c.summary.slice(0, 200), accept_by: null, source: "email" } }).eq("id", applicationId).eq("user_id", userId);
    await logEvent({ userId, actor: "agent:inbox", action: "funding.offered", applicationId, channel: "email", context: { amount_usd: Math.round(c.aid_amount_usd!) } });
  }
}

// called by the worker every 5 minutes. who is read when: lib/inbox-cadence
export async function scheduleInbox(now = new Date()) {
  const db = admin();
  // watch_expires_at arrives with migration 0044 (Gmail push): before it, every inbox is polled
  type Acct = { user_id: string; scopes: string | null; watch_expires_at?: string | null };
  const accounts = await every<Acct>((a, b) => db.from("mail_accounts").select("user_id, scopes, watch_expires_at").eq("status", "active").order("user_id").range(a, b)).catch(() =>
    every<Acct>((a, b) => db.from("mail_accounts").select("user_id, scopes").eq("status", "active").order("user_id").range(a, b)),
  );
  const readers = [...new Set(accounts.filter((a) => (a.scopes ?? "").includes("gmail.readonly")).map((a) => a.user_id))];
  const pushed = new Set(pushReady() ? accounts.filter((a) => a.watch_expires_at && Date.parse(a.watch_expires_at) > now.getTime()).map((a) => a.user_id) : []);
  if (!readers.length) return 0;
  // one check per user per 5-minute slot, and never a new one while the last is still waiting or running: when the
  // queue stalls (no AI credit), a check every 5 minutes piled up 1,000+ duplicates ahead of real work
  const slot = `${now.toISOString().slice(0, 13)}:${Math.floor(now.getUTCMinutes() / 5)}`;
  const [open, live] = await Promise.all([
    every<{ id: string; user_id: string }>((a, b) =>
      db.from("jobs").select("id, user_id").eq("agent", "system").eq("task", "inbox").in("status", ["queued", "running"]).order("id").range(a, b),
    ),
    // the stages couldn't be read: everyone keeps the 5-minute check rather than missing mail
    liveReaders(readers).catch(() => null),
  ]);
  const waiting = new Set(open.map((j) => j.user_id));
  let n = 0;
  for (const userId of readers) {
    if (waiting.has(userId) || !inboxDue(userId, live ? live.has(userId) : true, now, pushed.has(userId))) continue;
    await enqueue({ userId, agent: "system", task: "inbox", idempotencyKey: `inbox:${userId}:${slot}` });
    n++;
  }
  return n;
}

// the readers a school or a sponsor may write to soon: read every 5 minutes, the rest hourly (lib/inbox-cadence)
async function liveReaders(userIds: string[]): Promise<Set<string>> {
  const db = admin();
  const live = new Set<string>();
  for (const ids of chunks(userIds)) {
    const [apps, sponsors] = await Promise.all([
      every<{ id: string; user_id: string }>((a, b) => db.from("applications").select("id, user_id").in("user_id", ids).in("status", [...LIVE_STATUSES]).order("id").range(a, b)),
      every<{ id: string; user_id: string }>((a, b) => db.from("sponsor_contacts").select("id, user_id").in("user_id", ids).in("status", [...SPONSOR_WAITING]).order("id").range(a, b)),
    ]);
    for (const r of [...apps, ...sponsors]) live.add(r.user_id);
  }
  return live;
}

// a reply from a school office the agents emailed, or a bounce of one of those emails
async function learnFromMail(userId: string, from: string, text: string, at: number) {
  const db = admin();
  const addr = (from ?? "").toLowerCase();
  if (/mailer-daemon|postmaster|mail delivery/i.test(addr)) {
    const { data: sent } = await db.from("messages").select("to_email, purpose").eq("user_id", userId).eq("direction", "out").eq("status", "sent").gte("sent_at", new Date(Date.now() - 3 * 86_400_000).toISOString()).limit(50);
    for (const s of sent ?? []) {
      const to = (s.to_email ?? "").toLowerCase();
      if (!to || !sharedPurpose(s.purpose) || !text.toLowerCase().includes(to)) continue;
      const { data: c } = await db.from("contacts").select("school_id").eq("user_id", userId).eq("email", to).maybeSingle();
      await learnBounce(userId, c?.school_id, to);
    }
    return;
  }
  const { data: last } = await db.from("messages").select("sent_at, purpose").eq("user_id", userId).eq("direction", "out").eq("status", "sent").ilike("to_email", addr).order("sent_at", { ascending: false }).limit(1).maybeSingle();
  if (!last || !sharedPurpose(last.purpose)) return;
  const { data: c } = await db.from("contacts").select("school_id").eq("user_id", userId).eq("email", addr).maybeSingle();
  const hours = last.sent_at && at ? Math.max(0, (at - Date.parse(last.sent_at)) / 3_600_000) : null;
  await learnReply(userId, c?.school_id, addr, hours);
}
