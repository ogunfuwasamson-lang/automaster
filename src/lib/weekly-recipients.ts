// who gets the Monday report. a model writes each one (about $0.007), and until 22 dec 2026 it went to every account
// with emails on: 1,120 on 21 dec, most of them people who had left and had nothing in progress. now it goes to people
// with an application in progress, or who were here in the last two weeks (founder, 22 dec 2026). the morning digest,
// which costs nothing to write, still goes to everyone. pure, so it's tested
export const WEEKLY_ACTIVE_DAYS = 14;

export const IN_PROGRESS = ["preparing", "ready_for_review", "packet_approved", "submitted", "under_review", "interview", "waitlisted", "admitted", "accepted"] as const;

export function getsWeekly(p: { inProgress: boolean; lastSeen: string | null | undefined }, now = Date.now()): boolean {
  if (p.inProgress) return true;
  const seen = Date.parse(p.lastSeen ?? "");
  return Number.isFinite(seen) && now - seen <= WEEKLY_ACTIVE_DAYS * 86_400_000;
}
