// how often each applicant's Gmail is read (lib/inbox scheduleInbox). The general queue runs 5 jobs a minute, and a
// check every 5 minutes for everyone took all of it at about 25 connected applicants (review R4, dec 2026). Someone a
// school or a sponsor may write to soon (an application sent or decided, a sponsor asked) is still read every 5
// minutes; everyone else once an hour, in a 5-minute slot of their own so the hour's checks spread out. Portal
// verification codes don't wait on this: the portal agent reads those itself (lib/cloud-engine). Pure, so it's tested.

// an application at these stages can bring a receipt, an interview, a decision, an aid offer or a deposit deadline
export const LIVE_STATUSES = ["packet_approved", "submitted", "under_review", "interview", "admitted", "waitlisted", "accepted"] as const;

// a sponsor the applicant wrote to who hasn't answered yet
export const SPONSOR_WAITING = ["sent", "followed_up"] as const;

// the applicant's own 5-minute slot of the hour (0-11), the same every hour
export function hourSlot(userId: string): number {
  let h = 0;
  for (const c of userId) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return h % 12;
}

// is a check due in this 5-minute slot? The worker asks once a slot (api/worker), and a slow pass that runs into the
// next minute stays in the same slot. An inbox with a live Gmail watch (lib/gmail-push) is checked as mail arrives,
// so the poll is only the safety net Google advises: once every 6 hours
export function inboxDue(userId: string, live: boolean, now: Date, pushed = false): boolean {
  const mine = Math.floor(now.getUTCMinutes() / 5) === hourSlot(userId);
  if (pushed) return mine && now.getUTCHours() % 6 === hourSlot(userId) % 6;
  return live || mine;
}

// more due than one drain takes: how many extra drains to start, each its own function (api/worker/drain)
export function extraDrains(due: number, max: number, perDrain = 5): number {
  if (!(due > 0) || !(max > 0)) return 0;
  return Math.min(Math.floor(max), Math.ceil(due / perDrain));
}
