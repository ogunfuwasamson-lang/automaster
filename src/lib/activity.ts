// plain-english activity feed and the daily digest. pure: no db, no model, no cost.

export interface EventRow {
  actor: string;
  action: string;
  created_at: string;
  context?: Record<string, unknown> | null;
}

const LABELS: Record<string, string> = {
  "system.pinged": "agent loop checked",
  "document.uploaded": "document uploaded",
  "document.opened": "opened a document to read it",
  "document.extracted": "read a document into your profile",
  "document.unreadable": "couldn't read a document",
  "profile.patched": "updated your profile",
  "profile.consolidated": "cleaned up your profile",
  "preferences.updated": "saved your study preferences",
  "goals.updated": "you updated your goals",
  "profile.answered": "you answered a profile question",
  "ai.agreed": "you agreed to AI reading what you add",
  "answer.reported": "you reported an answer",
  "interview.turn": "interview answer saved",
  "recon.requested": "started a programme search",
  "recon.planned": "planned the search for programmes",
  "recon.discovered": "found programmes that may fit you",
  "program.asked": "you asked for a programme to be checked",
  "program.shortlisted": "shortlisted a programme",
  "program.researching": "still researching a programme",
  "program.dropped": "dropped a programme",
  "free.library_shortlist": "put checked programmes on your shortlist",
  "application.deadline_changed": "updated a deadline",
  "credits.check_returned": "gave you a credit back: the school's pages didn't answer everything",
  "library.dates_updated": "updated a programme's closing dates from its own page",
  "scholarship.started": "started a scholarship application",
  "references.requested": "drafted a request to a referee",
  "advice.destinations": "suggested more countries to study in",
  "scholarships.found": "found scholarships that match you",
  "funding.matched": "put scholarships you can apply for on your list",
  "matches.sent": "sent you your best programmes and scholarships",
  "application.prepare_requested": "started preparing an application",
  "application.planned": "planned an application",
  "artifact.drafted": "drafted an essay",
  "artifact.revised": "revised an essay",
  "artifact.ready_for_user": "an essay is ready for your review",
  "artifact.edited": "you edited an essay",
  "artifact.approved": "you approved an essay",
  "artifact.revision_requested": "you asked for a revision",
  "artifact.sent_back": "sent an essay back to be improved",
  "packet.approved": "you signed an application",
  "application.submitted": "application submitted",
  "fee_waiver.drafted": "drafted a fee-waiver request",
  "funding.plan_drafted": "wrote a funding plan",
  "email.scheduled": "email scheduled to send",
  "email.sent": "email sent",
  "email.cancelled": "email cancelled",
  "email.failed": "email failed to send",
  "email.outcome": "you logged an email reply",
  "mail.connected": "connected your Gmail",
  "mail.disconnected": "disconnected your Gmail",
  "calendar.connected": "connected Google Calendar",
  "calendar.disconnected": "disconnected Google Calendar",
  "calendar.lost": "Google Calendar needs reconnecting",
  "share.sent": "you shared a programme with a friend",
  "runner.started": "started filling in an application form",
  "runner.needs_you": "needs you on an application form",
  "runner.submitted": "sent an application",
  "runner.failed": "had a problem with an application form",
  "runner.connected": "connected the browser extension",
  "runner.queued": "you asked for a form to be filled in",
  "runner.stopped": "you stopped a form being filled in",
  "controls.paused": "you paused agents",
  "controls.resumed": "you resumed agents",
  "controls.dial_changed": "you changed what they may do alone",
  "controls.fee_envelope": "you changed the fee limit",
  "approval.approved": "you approved a request",
  "approval.rejected": "you declined a request",
  "job.failed": "a piece of work didn't finish",
  "inbox.decision_admit": "a school emailed an admission decision",
  "inbox.decision_reject": "a school emailed a decision",
  "inbox.decision_waitlist": "a school put you on its waitlist",
  "inbox.interview_invite": "a school invited you to interview",
  "inbox.document_request": "a school asked for a document",
  "inbox.action_required": "a school asked you to do something",
  "inbox.aid_offer": "a school emailed a funding offer",
  "inbox.fee_waiver_reply": "a school replied about the fee waiver",
  "inbox.account_or_verification": "a school emailed login or verification details",
  "inbox.submission_receipt": "a school confirmed it received your application",
  "inbox.info_or_marketing": "a school sent general information",
  "fee_waiver.granted": "a school waived your application fee",
  "fee_waiver.denied": "a school declined the fee waiver",
  "funding.offered": "a school offered funding",
  "runner.answers_from_profile": "answered a form's questions from your profile instead of asking you",
  "runner.answers_changed": "the school's form shortened or changed some answers: check them on its review page",
  "runner.portal_found": "found the application form",
  "runner.account_created": "created your account on a school's site",
  "runner.account_made": "you made your account on a school's site",
  "runner.password_reset": "reset your password on a school's site",
  // after an admission (0041)
  "offer.accepted": "you accepted an offer",
  "offer.declined": "you declined an offer",
  "offer.undone": "you took back an offer decision",
  "offer.facts_found": "read the school's pages about your offer",
  "move.started": "started planning your move",
  "journey.step": "a step on your plan was ticked off",
  "funding.admit_scholarships": "looked for awards open to admitted students",
  "email.drafted": "drafted an email for you to read and send",
  "decision.asked": "asked whether you've heard from a school",
  "decision.not_yet": "you said you haven't heard yet",
  "decision.found": "found a school's decision in your inbox",
  "visa.prepared": "prepared your visa pack",
  "visa.refused": "read your visa decision and planned what's next",
  "travel.searching": "is looking for flights and places to stay",
  "travel.found": "found travel options",
  "travel.price_drop": "spotted a fare drop",
  "travel.pay_link": "made a payment link for your trip",
  "city.guide_ready": "wrote your city guide",
  "city.week": "picked this week's events in your new city",
  "sponsor.added": "you added someone to ask for support",
  "sponsor.removed": "you removed someone from your sponsor list",
  "sponsor.suggested": "suggested who to ask for support with your studies",
  "sponsor.pledged": "a sponsor pledged support",
  "sponsor.replied": "a sponsor replied",
  "sponsor.declined": "a sponsor said not this time",
  "practice.finished": "finished a mock interview with you",
  "scam.flagged": "flagged an email that looks like a scam",
  "inbox.offer_accepted": "a school confirmed your acceptance",
  "inbox.visa_document": "your school sent your visa document",
  "inbox.visa_update": "a visa office emailed an update",
  "inbox.visa_refused": "a visa office emailed a decision",
  "inbox.housing": "a school emailed about housing",
  "inbox.orientation": "a school emailed about orientation",
  "inbox.sponsor_reply": "a sponsor replied to your request",
};

// status changes in the words the rest of the app uses for them
const STAGE: Record<string, string> = {
  shortlisted: "added to your shortlist",
  preparing: "essays started",
  ready_for_review: "essays ready for you to read",
  packet_approved: "you signed the application",
  submitted: "application submitted",
  under_review: "application under review at the school",
  interview: "interview stage",
  waitlisted: "placed on the waitlist",
  admitted: "admitted",
  rejected: "not admitted",
  withdrawn: "application withdrawn",
  "fee_waiver.granted": "application fee waived",
};

const ACTOR: Record<string, string> = {
  user: "you",
  system: "system",
  // what each agent does, in place of its name in the code
  "agent:recon": "research",
  "agent:library": "research",
  "agent:strategist": "planning",
  "agent:writer": "writing",
  "agent:redteam": "fact-checking",
  "agent:runner": "application form",
  "agent:closer": "funding",
  "agent:planner": "move planning",
};

export function actorLabel(actor: string): string {
  if (ACTOR[actor]) return ACTOR[actor];
  return actor.replace(/^agent:/, "");
}

// the runner's own bookkeeping (every run starting, errors, page records): the operator's, not the applicant's
const RUNNER_PLUMBING = /^runner\.(started|error|page|corrections|status_changed|moved_to_chrome|moved_to_phone|moved_to_cloud|login_revealed|failed)$/;
const APPLICANT_STOPS = new Set(["account", "login", "verification", "payment", "unpaid", "captcha", "blocked", "question", "missing", "documents", "personal", "closed", "review", "credits", "phone", "byhand", "test"]);

export function describe(e: EventRow): string | null {
  // internal plumbing stays out of the user's feed
  if (e.action.startsWith("guard.")) return null;
  if (RUNNER_PLUMBING.test(e.action)) return null;
  // a stop on our side isn't the applicant's to act on: the operator is told instead
  if (e.action === "runner.needs_you" && !APPLICANT_STOPS.has(String(e.context?.reason ?? ""))) return null;
  if (LABELS[e.action] && e.action.startsWith("decision.")) return LABELS[e.action];
  if (e.action.startsWith("decision.")) return `you recorded a decision: ${e.action.slice(9)}`;
  if (e.action.startsWith("application.") && !LABELS[e.action]) return STAGE[e.action.slice(12)] ?? `application moved to ${e.action.slice(12).replace(/_/g, " ")}`;
  if (e.action === "calendar.synced") {
    const n = (k: string) => Number(e.context?.[k] ?? 0);
    const parts = [n("added") && `added ${n("added")}`, n("updated") && `updated ${n("updated")}`, n("removed") && `removed ${n("removed")}`].filter(Boolean);
    return parts.length ? `${parts.join(", ")} date${n("added") + n("updated") + n("removed") === 1 ? "" : "s"} on your Google Calendar` : null;
  }
  const title = typeof e.context?.title === "string" ? ` (${e.context.title})` : "";
  // an event with no words here is bookkeeping (a WhatsApp message sent, credits granted). its raw name used to be
  // shown, so on 22 dec 2026, with the agents paused for three days, 128 people read "agents kept working" over
  // "Whatsapp sent"
  return LABELS[e.action] ? LABELS[e.action] + title : null;
}

// ---------------------------------------------------------------------------
// digest
// ---------------------------------------------------------------------------
export interface DigestInput {
  name: string | null;
  since: string;
  events: EventRow[];
  pendingApprovals: { title: string }[];
  draftsReady: { title: string }[];
  deadlines: { school: string; program: string; date: string; status: string }[];
  scheduledEmails: { subject: string; to: string | null; send_after: string | null }[];
  runnerNeedsYou: { school: string; note: string | null }[];
  // found since the last digest: the morning drop (lib/drop)
  freshPrograms?: { school: string; program: string; deadline: string | null }[];
  freshAwards?: { name: string }[];
  paused?: boolean; // the agents are stopped on our side (lib/ai-health)
  today: string; // YYYY-MM-DD
}

export interface Digest {
  headline: string;
  fresh?: string[]; // new for you: programmes and scholarships found since yesterday
  needs_you: string[];
  done: string[];
  coming_up: string[];
  empty: boolean;
  paused?: boolean;
}

export const PAUSED_NOTE = "The agents are paused on our side. They start again on their own, and your applications keep their place.";

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function buildDigest(d: DigestInput): Digest {
  const fp = d.freshPrograms ?? [];
  const fa = d.freshAwards ?? [];
  const fresh: string[] = fp.slice(0, 6).map((x) => `${x.school}: ${x.program}${x.deadline ? ` (closes ${x.deadline})` : ""}`);
  if (fa.length) fresh.push(`${plural(fa.length, "scholarship")} matched to you: ${fa.slice(0, 3).map((a) => a.name).join(", ")}${fa.length > 3 ? ` and ${fa.length - 3} more` : ""}`);
  const needs_you: string[] = [];
  if (d.pendingApprovals.length) needs_you.push(`${d.pendingApprovals.length} decision${d.pendingApprovals.length > 1 ? "s" : ""} in your queue: ${d.pendingApprovals.slice(0, 3).map((a) => a.title).join("; ")}`);
  for (const r of d.draftsReady.slice(0, 5)) needs_you.push(`review: ${r.title}`);
  for (const r of d.runnerNeedsYou) needs_you.push(`${r.school}: the agents stopped${r.note ? ` (${r.note})` : ""}`);

  // what agents did, grouped and counted
  const counts = new Map<string, number>();
  for (const e of d.events) {
    if (e.actor === "user") continue;
    const label = describe({ ...e, context: null });
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const done = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, n]) => (n > 1 ? `${l} ×${n}` : l));

  const coming_up: string[] = [];
  for (const x of d.deadlines) {
    const n = daysBetween(d.today, x.date);
    if (n < 0 || n > 30) continue;
    coming_up.push(`${x.school} · ${x.program}: deadline in ${n} day${n === 1 ? "" : "s"} (${x.status.replace(/_/g, " ")})`);
  }
  for (const m of d.scheduledEmails) coming_up.push(`email "${m.subject}"${m.to ? ` to ${m.to}` : ""} sends soon; you can still cancel it`);

  const urgent = d.deadlines.filter((x) => {
    const n = daysBetween(d.today, x.date);
    return n >= 0 && n <= 7 && !["submitted", "packet_approved"].includes(x.status);
  }).length;
  const found = fp.length && fa.length ? `${plural(fp.length, "new programme")} and ${plural(fa.length, "scholarship")} for you` : fp.length ? `${plural(fp.length, "new programme")} matched to you` : fa.length ? `${plural(fa.length, "scholarship")} matched to you` : "";
  const headline = urgent
    ? `${urgent} deadline${urgent > 1 ? "s" : ""} within a week`
    : found
      ? found
      : needs_you.length
      ? `${needs_you.length} thing${needs_you.length > 1 ? "s" : ""} need${needs_you.length > 1 ? "" : "s"} you`
      : d.paused
        ? "your agents are paused for now; nothing needs you today"
        : done.length
          ? "agents kept working; nothing needs you"
          : "quiet day";
  return { headline, fresh, needs_you, done, coming_up, empty: !fresh.length && !needs_you.length && !done.length && !coming_up.length, ...(d.paused ? { paused: true } : {}) };
}

export function digestText(g: Digest, appUrl: string, name: string | null, task?: { title: string; minutes: number; href: string } | null): string {
  const sec = (h: string, xs: string[]) => (xs.length ? `${h}\n${xs.map((x) => `- ${x}`).join("\n")}\n\n` : "");
  const today = task ? `today's task (about ${task.minutes} min)\n- ${task.title}: ${appUrl}${task.href}\n\n` : "";
  return `${name ? `hi ${name.split(" ")[0]},\n\n` : ""}${g.headline}.\n\n${g.paused ? `${PAUSED_NOTE}\n\n` : ""}${sec("new for you", g.fresh ?? [])}${today}${sec("needs you", g.needs_you)}${sec("done since your last email", g.done)}${sec("coming up", g.coming_up)}open your dashboard: ${appUrl}/dashboard\n\nturn this email off in settings: ${appUrl}/settings`;
}

// is it digest time (7am) for this timezone?
export function localHour(tz: string | null, now = new Date()): number {
  try {
    return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz || "UTC" }).format(now)) % 24;
  } catch {
    return now.getUTCHours();
  }
}
