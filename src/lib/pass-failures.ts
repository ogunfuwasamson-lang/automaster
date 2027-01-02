// failed scheduled passes as the console shows them (review R6; lib/caught writes the rows, one per pass and hour).
// pure, so it's tested

export type PassRow = { task: string; hour: string; count: number; last_message: string | null; last_at: string };
export type PassFailure = { task: string; n: number; last: string; message: string };

// per pass: how many failures in the rows given, and the latest error's text; the most recent first
export function groupPassFailures(rows: readonly PassRow[]): PassFailure[] {
  const by = new Map<string, PassFailure>();
  for (const r of rows) {
    const g = by.get(r.task) ?? { task: r.task, n: 0, last: r.last_at, message: r.last_message ?? "" };
    g.n += Number(r.count) || 0;
    if (r.last_at > g.last) {
      g.last = r.last_at;
      g.message = r.last_message ?? "";
    }
    by.set(r.task, g);
  }
  return [...by.values()].sort((a, b) => b.last.localeCompare(a.last));
}

// the names lib/caught is given in api/worker, and what each pass does
const NAMES: Record<string, string> = {
  schedule: "Reading the schedule",
  digests: "Morning digests",
  mailDrain: "Sending the morning emails and reminders",
  reportDrain: "Sending the Monday reports",
  digestEmail: "Sending a morning digest",
  inbox: "Inbox checks",
  weekly: "Monday emails",
  weeklyEmail: "Sending a Monday email",
  outbox: "Outgoing email",
  prices: "Exchange rates",
  resumable: "Restarting stopped applications",
  orphans: "Ready applications with no job",
  unread: "Papers with nobody reading them",
  matchRound: "Shortlists and awards from what's already checked",
  pause: "Stopping work for a pause, and putting it back",
  phones: "Forms left halfway on a phone",
  phoneForms: "Moving waiting forms to a phone",
  appApi: "Screens for the phone apps",
  push: "Alerts on phones",
  indexnow: "IndexNow: new pages",
  nudgeReviews: "Sign-off reminders",
  nudgeWaiting: "Weekly reminders to come back",
  noEssays: "Handing over applications with no essays",
  essayWaiting: "Questions waiting before an essay",
  starters: "Questions for essays while the agents rest",
  forms: "Finding each school's form",
  pages: "Looking at schools' pages again",
  redate: "Nightly deadline check",
  signedDue: "Reminders for signed applications",
  visaFacts: "Visa facts check reminder",
  whatsapp: "WhatsApp messages",
  telegram: "Setting up the Telegram bot",
  payNudges: "Payment reminders",
  creditWarning: "AI credit warning",
  creatorPilot: "Creator pilot pay",
  monthlyAlerts: "Deadline alert emails",
  moveDaily: "Planner's daily pass",
  learning: "Nightly lessons",
  library: "Library's daily additions",
  fundingRecheck: "Funding recheck",
  thousandUsers: "1,000 users notice",
  retention: "Retention sweep",
  gmailWatch: "Gmail push renewal",
  rekey: "Re-key pass",
  calendarSync: "Calendar sync",
  calendarAsk: "Calendar invitation",
  aiCheck: "AI provider check",
  freeWork: "Work that needs no AI, while it's paused",
  payments: "After a payment",
  reconcileCheckouts: "Checking unfinished payments",
  fileCopies: "Second copies of applicants' files",
  creditExpiry: "Pausing credit expiry",
  wallet: "Reading credits",
  sentEmail: "After an email went out",
  sending: "Messages and emails",
  signing: "Signing an application",
  formFilling: "Filling in a form",
  formsMachine: "The form-filling machine didn't answer",
  schoolMemory: "Notes about a school's form",
  whatsappSend: "WhatsApp: messages and lists",
  csp: "Scripts the browser rule would block",
};
export const passName = (task: string) => NAMES[task] ?? task;
