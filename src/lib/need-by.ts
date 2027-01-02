// which school needs an answer, and by when: the line under a question, so it never reads like one more form. pure
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
export const daysTo = (iso: string, today: string) => Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

// "closes on 9 January", "closes tomorrow, on 3 January". null: no date, or it has passed
export function closes(iso: string | null | undefined, today: string): string | null {
  if (!iso) return null;
  const n = daysTo(iso, today);
  if (!(n >= 0)) return null;
  const when = n === 0 ? "today" : n === 1 ? "tomorrow" : n <= 7 ? `in ${n} days` : null;
  return `closes ${when ? `${when}, on ` : "on "}${day(iso)}${n > 300 ? ` ${iso.slice(0, 4)}` : ""}`;
}

// what's said with a question one school's form or essay waits for
export const waitingLine = (school: string | null, iso: string | null | undefined, today: string): string => {
  const c = closes(iso, today);
  return school ? `${school}'s form is waiting for this${c ? `, and ${c}` : ""}.` : `A school's form is waiting for this${c ? `, and ${c}` : ""}.`;
};
// ...and with one every form asks: the school that closes first is the one it's for
export const nextLine = (next: { school: string; closes: string | null } | null, today: string): string | null => {
  const c = next ? closes(next.closes, today) : null;
  return c ? `${next!.school}'s form asks for it, and ${c}.` : null;
};

// a school's form first, then what an essay waits for; in each, the soonest date first, and one whose date has passed last
export function bySoonest<T extends { essay: boolean; closes: string | null }>(rows: T[], today: string): T[] {
  const late = (r: T) => !!r.closes && r.closes < today;
  return [...rows].sort((a, b) => Number(late(a)) - Number(late(b)) || Number(a.essay) - Number(b.essay) || (a.closes ?? "9999").localeCompare(b.closes ?? "9999"));
}
