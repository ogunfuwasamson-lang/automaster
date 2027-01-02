// when the worker's recurring tasks run (api/worker). The worker is called every minute; each task below runs once
// per period, on the first call at or after its time, so a missed or slow call no longer skips it for the day (review
// R2, dec 2026). Two tasks were pinned to minutes the worker never reached (7, and 11 and 41), so they never ran
// (review R1). Pure, so the schedule is tested (tests/worker-schedule.test.ts).

export type Period = "day" | "hour" | "half-hour";
export type Slot = { period: Period; at: number }; // at: an hour of the day (UTC), or a minute of the hour or half-hour

export const SCHEDULE = {
  // Gmail push: start or renew each inbox's watch before Gmail lets it lapse (lib/gmail-push)
  gmailWatch: { period: "day", at: 0 },
  // what isn't account data goes when its time is up: page visits after 13 months, AI prompts and replies and
  // finished jobs after 90 days (lib/retention)
  retention: { period: "day", at: 1 },
  // the nightly learning pass, under a staff account
  learning: { period: "day", at: 2 },
  // african prices follow the exchange rate (refreshes when 25+ days old)
  prices: { period: "day", at: 3 },
  // the checked programme list grows by about 100 programmes a day (agents/library)
  library: { period: "day", at: 3 },
  // search engines hear about pages that are new or re-checked since yesterday
  indexnow: { period: "day", at: 4 },
  // every live application's deadline, chosen again from the school's rounds (lib/deadline-check): after the night's
  // research, before the morning emails quote it
  redate: { period: "day", at: 4 },
  // signed applications close to their deadline: the applicant at 14, 7, 3 and 1 days, the team once a day
  signedDue: { period: "day", at: 6 },
  // the visa money and work rules in lib/destinations are due another look on the governments' pages
  visaFacts: { period: "day", at: 6 },
  // funding statuses roll over by date, and the records due their quarterly look are queued
  fundingRecheck: { period: "day", at: 5 },
  // the operator hears once when Ivyward reaches 1,000 users
  thousandUsers: { period: "day", at: 6 },
  // the planner's pass for everyone near or after an admission
  moveDaily: { period: "day", at: 7 },
  // saved secrets onto the current key and form, and each portal login's answers saved with it (lib/rekey, review S8)
  rekey: { period: "day", at: 8 },
  // engaged applicants who haven't paid: the next email in their sequence, at 10am their time
  payNudges: { period: "hour", at: 0 },
  // the weekly "applications waiting on you" reminder (its notice key lets it through once a week per applicant)
  nudgeWaiting: { period: "hour", at: 5 },
  // applications whose school asks for no essays, with nothing left to wait for (lib/no-essays)
  noEssays: { period: "hour", at: 35 },
  // while the agents rest: three questions for the essays they'll write when they're back (lib/essay-ask)
  starters: { period: "hour", at: 45 },
  // WhatsApp updates for applicants who have gone quiet
  whatsapp: { period: "hour", at: 20 },
  // the one-time ask to connect a calendar, at 9am the applicant's time
  calendarAsk: { period: "hour", at: 20 },
  // creator pilot pay: first-pack awards, the 25-student bonus, and releasing pay past its 14-day hold
  // (creator_pilot_tick, supabase/migrations/0049)
  creatorPilot: { period: "hour", at: 15 },
  // each uploaded file's second copy, with another company (lib/file-copies)
  fileCopies: { period: "hour", at: 40 },
  // papers waiting to be read with no job to read them join the line again (lib/document-register)
  unread: { period: "hour", at: 35 },
  // checkouts we never heard back about: someone who paid gets their credits within the hour (lib/billing)
  reconcileCheckouts: { period: "hour", at: 25 },
  // the Telegram bot: Telegram knows where to send its messages, and its page says what it does (lib/telegram)
  telegram: { period: "hour", at: 5 },
  // each school's form, found while the essays are being written, so the applicant can make their account (lib/school-account)
  forms: { period: "half-hour", at: 20 },
  // schools' own pages, looked at again: what a programme asks for, and whether its closing date is still there (lib/page-read)
  pages: { period: "half-hour", at: 5 },
  // warn the operator before the AI credit runs out
  creditWarning: { period: "half-hour", at: 10 },
} as const satisfies Record<string, Slot>;

export type Task = keyof typeof SCHEDULE;

// the period a call falls in, once the task's time in it has come ("2026-12-07", "2026-12-07T09",
// "2026-12-07T09:1"); null before. Keys of one task sort in time order, so a stored key can be compared with "<"
export function periodKey(s: Slot, now: Date): string | null {
  const iso = now.toISOString();
  const h = now.getUTCHours();
  const m = now.getUTCMinutes();
  if (s.period === "day") return h >= s.at ? iso.slice(0, 10) : null;
  if (s.period === "hour") return m >= s.at ? iso.slice(0, 13) : null;
  return m % 30 >= s.at ? `${iso.slice(0, 13)}:${m < 30 ? 0 : 1}` : null;
}

// the key to claim if the task should run now, given the key of its last run; null if it ran this period already
export function dueKey(task: Task, now: Date, last: string | null | undefined): string | null {
  const want = periodKey(SCHEDULE[task], now);
  return want && !(last && last >= want) ? want : null;
}

// is the worker still being called every minute? from the key of its half-hourly task's last run: that should never be
// more than about 40 minutes old, so 90 minutes means the caller has stopped (api/health)
export function workerAlive(last: string | null | undefined, now: Date): boolean {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}):([01])$/.exec(last ?? "");
  if (!m) return false;
  const began = Date.parse(`${m[1]}:${m[2] === "1" ? "30" : "00"}:00Z`);
  return now.getTime() - began < 90 * 60_000;
}
