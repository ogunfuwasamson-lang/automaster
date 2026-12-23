// how long Ivyward keeps what isn't account data (the founder's choice, 7 dec 2026; review S6). The privacy page
// states the same periods (app/privacy), and lib/retention applies them daily. Pure, so it's tested.
export const RETENTION = {
  visitsMonths: 13, // page visits (lib/visits): the growth numbers compare a year with the one before
  aiTextDays: 90, // the raw prompts and replies of AI calls; each call's model, tokens and cost stay
  jobsDays: 90, // background jobs once finished (done, failed or cancelled)
  liveHours: 24, // the live browser's last picture, and anything typed that a stopped session left behind
};

// the oldest moment each kind is kept from
export function cutoffs(now: Date): { visits: string; aiText: string; jobs: string; live: string } {
  const visits = new Date(now);
  visits.setUTCMonth(visits.getUTCMonth() - RETENTION.visitsMonths);
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
  return { visits: visits.toISOString(), aiText: days(RETENTION.aiTextDays), jobs: days(RETENTION.jobsDays), live: days(RETENTION.liveHours / 24) };
}
