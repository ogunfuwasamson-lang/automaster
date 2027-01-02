import "server-only";
import { admin } from "@/lib/supabase/admin";
import { guard } from "@/lib/guard";
import { logEvent, recordOutcome } from "@/lib/events";
import { MailAuthError, gmailConfigured, mailAccount, sendAs } from "@/lib/gmail";
import { isEmail } from "@/lib/mime";
import { chargeRequestSent, coverRequest, type PaymentNeed } from "@/lib/billing";
import { isShowAccount } from "@/lib/show-account";
import { releaseRequest } from "@/lib/wallet";
import { notify, resolve } from "@/lib/notify";
import { learnSent } from "@/lib/school-memory";
import { alert } from "@/lib/alerts";
import { caught, counted, noteFailure } from "@/lib/caught";

// the outbox. a message goes draft -> scheduled (undo window) -> sent.
// user-approved sends get a short undo window; ones the agents wrote wait for the applicant's yes (askToSend), unless the
// applicant chose to let them go out by themselves (the dial: email.new_contact).

export const USER_UNDO_SECONDS = 60;

// emails that only ever go out on the applicant's own tap, whatever the dial says: to people they know personally
// (a manager, a former boss), and ones that decide or state something for them (turning an offer down, asking to
// defer, a letter of continued interest). the agents draft them; the applicant reads and sends
export const PERSONAL_PURPOSES = ["sponsor_request", "sponsor_followup"];
export const DECIDING_PURPOSES = ["offer_decline", "deferral_request", "loci"];
export const alwaysAsks = (purpose: string | null | undefined) => PERSONAL_PURPOSES.includes(purpose ?? "") || DECIDING_PURPOSES.includes(purpose ?? "");

type Result = { ok: true; sendAt: string } | { ok: false; reason: string; needsApproval?: boolean; payment?: NonNullable<PaymentNeed> };

async function messageRow(userId: string, messageId: string) {
  const { data } = await admin()
    .from("messages")
    .select("id, user_id, thread_id, to_email, subject, body, status, purpose, approved_by_user_at, threads(application_id, applications(programs(school_id)))")
    .eq("id", messageId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  const t = data.threads as unknown as { application_id: string | null; applications: { programs: { school_id: string } } | null } | null;
  return { ...data, applicationId: t?.application_id ?? null, schoolId: t?.applications?.programs?.school_id ?? null };
}

async function rateCounts(userId: string, to: string) {
  const db = admin();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [{ count: day }, { count: contact }] = await Promise.all([
    db.from("messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("direction", "out").in("status", ["sent", "scheduled"]).gte("created_at", since),
    db.from("messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("direction", "out").in("status", ["sent", "scheduled"]).ilike("to_email", to),
  ]);
  return { per_day: day ?? 0, per_contact_total: contact ?? 0 };
}

// one notice for a batch of the same kind (three referees, one application), not one for each email
const askKey = (applicationId: string | null, purpose: string | null) => `send:${applicationId ?? "none"}:${purpose ?? "email"}`;
const WHO: Record<string, string> = { reference_request: "to your referees", fee_waiver: "asking for the fee to be waived", supervisor_intro: "to a possible supervisor", scholarship_inquiry: "about a scholarship", aid_reconsideration: "asking for more aid" };

// an email the agents wrote is ready: nothing is sent until the applicant has read it and pressed send
async function askToSend(userId: string, m: { id: string; subject: string | null; purpose: string | null; applicationId: string | null }) {
  await notify({
    userId,
    key: askKey(m.applicationId, m.purpose),
    kind: "setup",
    urgent: true,
    title: `Read and send your email ${WHO[m.purpose ?? ""] ?? "to the school"}`,
    body: `"${m.subject ?? "Your email"}" is written and ready. Nothing is sent until you say so.`,
    href: `/messages?m=${m.id}`,
    actionLabel: "Read it",
    email: true,
  });
}

// the last of a batch was sent or thrown away: the notice goes
export async function sentOrGone(userId: string, applicationId: string | null, purpose: string | null) {
  const db = admin();
  let q = db.from("messages").select("id, threads!inner(application_id)", { count: "exact", head: true }).eq("user_id", userId).eq("direction", "out").eq("status", "draft").eq("purpose", purpose ?? "email");
  if (applicationId) q = q.eq("threads.application_id", applicationId);
  const { count, error } = await q;
  if (!error && !count) await resolve(userId, askKey(applicationId, purpose));
}

// a fee waiver counts as asked for once a letter has gone, from here or from their own email. it used to be written when
// the letter was drafted, and 29 applications said "waiver asked for" with nothing sent (31 dec 2026)
export async function waiverAsked(userId: string, applicationId: string | null, purpose: string | null) {
  if (purpose !== "fee_waiver" || !applicationId) return;
  await admin().from("applications").update({ fee_waiver_status: "requested" }).eq("id", applicationId).eq("user_id", userId).is("fee_waiver_status", null);
}

export async function schedule(userId: string, messageId: string, by: "user" | "agent"): Promise<Result> {
  const m = await messageRow(userId, messageId);
  if (!m) return { ok: false, reason: "message not found" };
  if (m.status !== "draft" && m.status !== "failed") return { ok: false, reason: `message is ${m.status}` };
  const to = (m.to_email ?? "").trim();
  if (!isEmail(to)) return { ok: false, reason: "add the recipient's official email address first" };
  if (!(await isShowAccount(userId))) {
    if (!gmailConfigured()) return { ok: false, reason: "email sending isn't set up on this server yet" };
    const acct = await mailAccount(userId);
    if (!acct || acct.status !== "active") return { ok: false, reason: "connect your gmail to send from here" };
  }

  // may the agents send this one by themselves? asked before anything is charged. Personal and deciding emails never
  // leave on the agents' say-so (lib/policy: always the applicant's); the rest wait for a yes too, unless the applicant
  // switched "First emails to schools" to go out on its own in their settings
  let undo = USER_UNDO_SECONDS;
  if (by === "agent" && alwaysAsks(m.purpose as string | null)) {
    const v = await guard(userId, PERSONAL_PURPOSES.includes(m.purpose as string) ? "email.personal" : "decide.offer", { agent: "closer", schoolId: m.schoolId });
    return { ok: false, reason: v.reason, needsApproval: true };
  }
  if (by === "agent") {
    const v = await guard(userId, "email.new_contact", { agent: "closer", schoolId: m.schoolId, rateCounts: await rateCounts(userId, to) });
    if (v.kind === "blocked") return { ok: false, reason: v.reason };
    if (v.kind === "needs_approval") {
      await askToSend(userId, m).catch(counted("sending", undefined));
      return { ok: false, reason: v.reason, needsApproval: true };
    }
    undo = v.kind === "allow_with_undo" ? v.undoSeconds : 0;
  }
  // a funding request's credit is set aside now, spent once the email has gone, and comes back if it never does
  const pay = await coverRequest(userId, messageId).catch(caught("payments", null));
  if (pay) {
    if (by === "agent")
      await notify({ userId, key: `payreq:${messageId}`, kind: "setup", title: pay.kind === "pack" ? `A funding request is ready: buy ${pay.label} to send it` : pay.kind === "request" ? `A funding request is ready: pay ${pay.label} to send it` : "A funding request is ready: subscribe to send it", body: `"${m.subject ?? "Funding request"}" is drafted and checked. It goes out as soon as it's paid for.`, href: `/messages?m=${messageId}`, actionLabel: pay.kind === "pack" ? "Buy a pack" : pay.kind === "request" ? `Pay ${pay.label}` : "Subscribe" }).catch(counted("sending", null));
    return { ok: false, reason: pay.note, payment: pay };
  }

  const sendAt = new Date(Date.now() + undo * 1000).toISOString();
  const { data, error } = await admin()
    .from("messages")
    .update({ status: "scheduled", send_after: sendAt, last_error: null, attempts: 0, approved_by_user_at: by === "user" ? new Date().toISOString() : null })
    .eq("id", messageId)
    .in("status", ["draft", "failed"])
    .select("id");
  if (error || !data?.length) {
    // not scheduled after all. If another click scheduled it, that one's credit stays
    const { data: now } = await admin().from("messages").select("status").eq("id", messageId).maybeSingle();
    if (now && !["scheduled", "sent"].includes(now.status as string)) await releaseRequest(userId, messageId);
    return { ok: false, reason: error?.message ?? "message changed; refresh" };
  }
  if (by === "user") await sentOrGone(userId, m.applicationId, m.purpose as string | null).catch(counted("sending", undefined));
  await logEvent({ userId, actor: by === "user" ? "user" : "agent:closer", action: "email.scheduled", applicationId: m.applicationId, channel: "email", context: { messageId, to, sendAt, purpose: m.purpose } });
  return { ok: true, sendAt };
}

// a letter waiting out its few minutes goes now, on the applicant's own tap. never one that's already being sent
// (sendDue counts the try as it takes a letter): its send_after is a lease then, and moving it would send it twice
export async function sendNow(userId: string, messageId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { data } = await admin()
    .from("messages")
    .update({ send_after: now, approved_by_user_at: now })
    .eq("id", messageId)
    .eq("user_id", userId)
    .eq("status", "scheduled")
    .eq("attempts", 0)
    .select("id");
  if (!data?.length) return false;
  await logEvent({ userId, actor: "user", action: "email.scheduled", channel: "email", context: { messageId, sendAt: now, hurried: true } });
  return true;
}

export async function cancel(userId: string, messageId: string) {
  const { data } = await admin()
    .from("messages")
    .update({ status: "draft", send_after: null })
    .eq("id", messageId)
    .eq("user_id", userId)
    .eq("status", "scheduled")
    .select("id");
  if (!data?.length) return false;
  await releaseRequest(userId, messageId);
  await logEvent({ userId, actor: "user", action: "email.cancelled", channel: "email", context: { messageId } });
  return true;
}

// called by the worker every minute
export async function sendDue(limit = 20) {
  const db = admin();
  const now = new Date().toISOString();
  const { data: due } = await db.from("messages").select("id, user_id, attempts").eq("status", "scheduled").lte("send_after", now).order("send_after").limit(limit);
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const d of due ?? []) {
    // lease: push send_after forward so a parallel worker skips it, and count the try (sendNow leaves it alone then)
    const attempt = ((d.attempts as number | null) ?? 0) + 1;
    const { data: leased } = await db
      .from("messages")
      .update({ send_after: new Date(Date.now() + 5 * 60_000).toISOString(), attempts: attempt })
      .eq("id", d.id)
      .eq("status", "scheduled")
      .lte("send_after", now)
      .select("id")
      .maybeSingle();
    if (!leased) continue;
    results.push(await sendOne(d.user_id, d.id, attempt));
  }
  return results;
}

async function sendOne(userId: string, messageId: string, attempt: number) {
  const db = admin();
  const m = await messageRow(userId, messageId);
  if (!m) return { id: messageId, ok: false, error: "gone" };

  // a pulled ripcord holds agent-initiated mail (the user's own approved sends still go)
  const { data: cords } = await db.from("ripcords").select("scope_kind, scope_value").eq("user_id", userId).eq("active", true);
  const held = !m.approved_by_user_at && (cords ?? []).some((c) => c.scope_kind === "all" || (c.scope_kind === "capability" && c.scope_value?.startsWith("email")) || (c.scope_kind === "agent" && c.scope_value === "closer") || (c.scope_kind === "school" && c.scope_value === m.schoolId));
  if (held) {
    await db.from("messages").update({ status: "draft", send_after: null, last_error: "held: agents are paused" }).eq("id", messageId);
    await releaseRequest(userId, messageId);
    return { id: messageId, ok: false, error: "held by ripcord" };
  }

  // the stores' reviewers: it's marked as sent, and goes nowhere. nothing is learned from it either
  if (await isShowAccount(userId)) {
    await markSent(messageId, { sent_at: new Date().toISOString(), attempts: attempt });
    await chargeRequestSent(userId, messageId).catch(counted("payments", undefined));
    await logEvent({ userId, actor: m.approved_by_user_at ? "user" : "agent:closer", action: "email.sent", applicationId: m.applicationId, channel: "email", context: { messageId, to: m.to_email, purpose: m.purpose, via: "nowhere: a test account" } });
    return { id: messageId, ok: true };
  }

  const { data: prof } = await db.from("profiles").select("full_name, profile").eq("id", userId).single();
  const fromName = (prof?.profile as { identity?: { full_name?: string } } | null)?.identity?.full_name || prof?.full_name || null;
  const { data: thread } = await db.from("threads").select("gmail_thread_id").eq("id", m.thread_id).single();
  let sent: Awaited<ReturnType<typeof sendAs>>;
  try {
    sent = await sendAs(userId, { to: m.to_email!, subject: m.subject ?? "", body: m.body, fromName, threadId: thread?.gmail_thread_id });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const final = e instanceof MailAuthError || attempt >= 3;
    await db
      .from("messages")
      .update(final ? { status: e instanceof MailAuthError ? "draft" : "failed", send_after: null, attempts: attempt, last_error: msg } : { attempts: attempt, last_error: msg, send_after: new Date(Date.now() + attempt * 5 * 60_000).toISOString() })
      .eq("id", messageId);
    if (final) await releaseRequest(userId, messageId);
    if (final) await logEvent({ userId, actor: "system", action: "email.failed", applicationId: m.applicationId, channel: "email", context: { messageId, error: msg } });
    return { id: messageId, ok: false, error: msg };
  }

  // Gmail has it: from here on it's sent, whatever else fails. it used to share the sender's try block, so a database
  // hiccup after Gmail accepted an email to a school put it back in the queue and it went out again, up to three times
  await markSent(messageId, { sent_at: new Date().toISOString(), gmail_message_id: sent.id, attempts: attempt });
  try {
    await chargeRequestSent(userId, messageId).catch(counted("payments", undefined));
    await db.from("threads").update({ status: "open", gmail_thread_id: sent.threadId }).eq("id", m.thread_id);
    await waiverAsked(userId, m.applicationId, m.purpose as string | null).catch(counted("sending", undefined));
    const personal = PERSONAL_PURPOSES.includes(m.purpose as string);
    await db.from("contacts").upsert(
      { user_id: userId, school_id: personal ? null : m.schoolId, email: m.to_email!.toLowerCase(), contact_class: personal ? "other" : m.purpose === "supervisor_intro" ? "faculty" : m.purpose === "fee_waiver" || m.purpose === "offer_decline" || m.purpose === "deferral_request" || m.purpose === "loci" ? "admissions" : "aid_office", first_contacted_at: new Date().toISOString() },
      { onConflict: "user_id,email", ignoreDuplicates: true },
    );
    // a sponsor's email went out: where that request stands (lib/sponsors)
    if (personal) await import("@/lib/sponsors").then((s) => s.markSent(userId, messageId, m.purpose === "sponsor_followup")).catch(counted("sending", undefined));
    await learnSent(userId, m.schoolId, m.to_email!, m.purpose as string).catch(counted("sending", undefined));
    const eventId = await logEvent({ userId, actor: m.approved_by_user_at ? "user" : "agent:closer", action: "email.sent", applicationId: m.applicationId, channel: "email", context: { messageId, to: m.to_email, purpose: m.purpose, via: "gmail" } });
    await recordOutcome({ userId, eventId, applicationId: m.applicationId ?? undefined, kind: "proxy", label: "sent", source: "system" });
  } catch (e) {
    await noteFailure("sentEmail", e);
  }
  return { id: messageId, ok: true };
}

// write down that it went, trying a few times. if the database still refuses, the operator hears at once: the message
// would otherwise look unsent, and the next pass would send it to the school again
async function markSent(messageId: string, row: Record<string, unknown>): Promise<void> {
  let why = "";
  for (let i = 0; i < 4; i++) {
    const { error } = await admin().from("messages").update({ status: "sent", last_error: null, send_after: null, ...row }).eq("id", messageId);
    if (!error) return;
    why = error.message;
    await new Promise((r) => setTimeout(r, 250 * 2 ** i));
  }
  await alert("outbox:unrecorded", "An email went out but couldn't be marked as sent", { message: messageId, error: why, risk: "it may be sent again in 5 minutes: mark it sent in the database" });
}
