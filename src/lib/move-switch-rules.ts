// the parts of the work after an admission the operator can switch off (lib/move-switches). pure, so the console
// and the agents read the same names. everything starts on.
export const SWITCHES = [
  ["decisions", "Decision watch", "Asks applicants about decisions that are due, reads offers and acceptances"],
  ["plan", "Move plan", "The dated plan after an admission, its reminders and the daily planning pass"],
  ["funding", "Funding after admission", "Outside scholarships, the funding gap, deposit waivers"],
  ["sponsors", "Employer sponsorship", "Drafts to the applicant's manager, employer or former boss (always approved by them)"],
  ["visa", "Visa help", "Visa checklist research, letters, the form answer sheet, refusal recovery"],
  ["travel", "Travel", "Flight, first-night and car searches, the price watch, payment-link bookings"],
  ["city", "City guide and events", "The city guide and the weekly events roundup"],
  ["practice", "Mock interviews", "Visa and school interview practice"],
  ["scam", "Scam shield", "Scam checks on emails, letters and listings"],
] as const;

export type SwitchId = (typeof SWITCHES)[number][0];
export type MoveSwitches = Record<SwitchId, boolean>;

export const DEFAULT_SWITCHES: MoveSwitches = Object.fromEntries(SWITCHES.map(([id]) => [id, true])) as MoveSwitches;

// anything odd reads as the default (on): a typo can't switch a feature off by accident
export function parseSwitches(raw: unknown): MoveSwitches {
  let o: Record<string, unknown> = {};
  try {
    o = (typeof raw === "string" ? JSON.parse(raw) : raw) as Record<string, unknown>;
  } catch {}
  if (!o || typeof o !== "object" || Array.isArray(o)) o = {};
  return Object.fromEntries(SWITCHES.map(([id]) => [id, typeof o[id] === "boolean" ? (o[id] as boolean) : true])) as MoveSwitches;
}
