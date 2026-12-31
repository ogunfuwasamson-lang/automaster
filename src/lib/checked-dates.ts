// the last day an applicant from abroad can apply, read on the schools' own pages just before the message about their
// best matches went to students (31 dec 2026; founder: "ask them to act swiftly"). a library row can be right and still be
// about somebody else: another country's applicants, last year, a scholarship form. so in that message the day read on
// the page goes first (lib/best-matches). out: applications have closed, it isn't a course they could choose, or the day we
// hold is somebody else's and the page doesn't give theirs. once its day has passed, a course has closed. doubt: no
// official page we could open gives the day, so the one we hold is said as likely, and one that's been read goes first.
// the library catches up at its own re-check, so a reading only counts for a few weeks
import data from "@/content/checked-dates.json";

export type CheckedDate = { date?: string; out?: "closed" | "gone" | "unknown"; doubt?: true; page: string };
const READ: { checked: string; programmes: Record<string, CheckedDate> } = data as { checked: string; programmes: Record<string, CheckedDate> };
const FRESH_DAYS = 45;

export function checkedDate(programId: string | null | undefined, today: string, read = READ): CheckedDate | null {
  const found = programId ? read.programmes[programId] : undefined;
  if (!found || (Date.parse(today) - Date.parse(read.checked)) / 86_400_000 > FRESH_DAYS) return null;
  return found.date && found.date < today ? { out: "closed", page: found.page } : found;
}
