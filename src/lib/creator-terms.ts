// the creator pilot's terms (founder, 11 dec 2026). pure, so the dashboard, the operator console, the payout check and
// the tests read the same numbers. the database holds the same numbers in creator_pay_settings (supabase/migrations
// 0048 to 0050), which is what actually prices each sign-up; keep the two in step.
//   onboarding: ONBOARD_USD for every student who came through the creator's link, made an account, uploaded a CV and
//               filled every profile field the pilot asks for (creator_pay_settings.required_paths). capped at
//               ONBOARD_CAP_USD a creator (200 students); sign-ups past the cap still count, unpaid.
//   pack:       PACK_USD more when that student buys their first application pack within PACK_WINDOW_DAYS of
//               signing up. no cap: each one comes with a sale. a refunded pack takes it back.
//   bonus:      BONUS_USD once, at BONUS_AT onboarded students.
//   hold:       every amount waits HOLD_DAYS before it can be withdrawn, so duplicates and refunds drop out.
//   payouts:    from MIN_WITHDRAWAL_USD, in the creator's own currency at the day's rate.
//   content:    VIDEOS_PER_MONTH original videos a month, marked as a paid partnership.
// duplicates (the same device as an earlier sign-up), self-referrals and existing accounts don't count.

export const TERMS = {
  onboardUsd: 0.5,
  packUsd: 2,
  packWindowDays: 60,
  holdDays: 14,
  bonusUsd: 5,
  bonusAt: 25,
  onboardCapUsd: 100,
  minWithdrawal: 5,
  videosPerMonth: 2,
  payoutHours: 48,
  maxLinks: 10,
} as const;

export const ZONE = "Africa/Lagos";

// the version of the creator terms (components/legal/creator-terms) an applicant agrees to
export const CREATOR_TERMS_VERSION = "11 December 2026";

// dollars as the dashboard shows them: cents only when there are some
export const usd = (n: number) => {
  const v = Math.round(n * 100) / 100;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

// "2026-11" for a moment, in Lagos
export function monthKey(d: Date | string): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit" }).formatToParts(typeof d === "string" ? new Date(d) : d);
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}`;
}

// "2026-11-24" for a moment, in Lagos
export function dayKey(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(typeof d === "string" ? new Date(d) : d);
}

export const monthLabel = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

// the first moment of a Lagos month, as an ISO string (Lagos is UTC+1 all year)
export const monthStart = (key: string) => new Date(`${key}-01T00:00:00+01:00`).toISOString();

// where a creator stands against the pilot's milestones, from how many onboarded students they have
export function pilotProgress(onboarded: number): { toBonus: number; bonusEarned: boolean; capAt: number; toCap: number; capped: boolean } {
  const capAt = Math.round(TERMS.onboardCapUsd / TERMS.onboardUsd);
  return {
    toBonus: Math.max(0, TERMS.bonusAt - onboarded),
    bonusEarned: onboarded >= TERMS.bonusAt,
    capAt,
    toCap: Math.max(0, capAt - onboarded),
    capped: onboarded >= capAt,
  };
}

// what this many onboarded students and first packs earn, bonus included
export function pilotEarnings(onboarded: number, packs: number): number {
  const capAt = Math.round(TERMS.onboardCapUsd / TERMS.onboardUsd);
  const onboarding = Math.min(onboarded, capAt) * TERMS.onboardUsd;
  return Math.round((onboarding + packs * TERMS.packUsd + (onboarded >= TERMS.bonusAt ? TERMS.bonusUsd : 0)) * 100) / 100;
}

// the weeks of a month (monday to sunday, as far as they fall in it), for the one-video-a-week check
export function weeksOf(key: string): { from: string; to: string }[] {
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: { from: string; to: string }[] = [];
  let start = 1;
  for (let d = 1; d <= last; d++) {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 sunday
    if (dow === 0 || d === last) {
      out.push({ from: `${key}-${String(start).padStart(2, "0")}`, to: `${key}-${String(d).padStart(2, "0")}` });
      start = d + 1;
    }
  }
  // a stub of a day or two at either end joins the week next to it
  if (out.length > 1 && dayCount(out[0]) < 3) out.splice(0, 2, { from: out[0].from, to: out[1].to });
  if (out.length > 1 && dayCount(out[out.length - 1]) < 3) out.splice(-2, 2, { from: out[out.length - 2].from, to: out[out.length - 1].to });
  return out;
}
const dayCount = (w: { from: string; to: string }) => Number(w.to.slice(8)) - Number(w.from.slice(8)) + 1;

// where a video was posted, from its address
export function platformOf(url: string): string | null {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    host = u.hostname.replace(/^(www|m|vm|vt)\./, "").toLowerCase();
  } catch {
    return null;
  }
  if (/(^|\.)tiktok\.com$/.test(host)) return "TikTok";
  if (/(^|\.)instagram\.com$/.test(host)) return "Instagram";
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "YouTube";
  if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) return "X";
  if (/(^|\.)(facebook\.com|fb\.watch)$/.test(host)) return "Facebook";
  if (/(^|\.)linkedin\.com$/.test(host)) return "LinkedIn";
  if (/(^|\.)snapchat\.com$/.test(host)) return "Snapchat";
  if (/(^|\.)threads\.(net|com)$/.test(host)) return "Threads";
  return "Other";
}

// a link code: lowercase letters, digits and hyphens, 3 to 24 characters, starting with a letter or digit
export const CODE = /^[a-z0-9][a-z0-9-]{2,23}$/;
export const cleanCode = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);


// link previews and crawlers aren't visitors
export const isBot = (ua: string | null) => !ua || /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|embedly|vkshare|pinterest|headless|curl|wget|python|okhttp/i.test(ua);
