// the closing dates a programme's page prints now, against the ones we hold. a model reads the page's own lines and says which
// stored rounds still stand (agents/library read_dates); this keeps it honest: a date it gives has to be one the page
// printed. pure
import type { Round } from "@/lib/deadline";
import { prints, type Printed } from "@/lib/page-facts";

export interface DatesSaid {
  rounds: { round: string; date: string; intake: string; funding_priority: "yes" | "no" | "unknown"; notes: string }[]; // application dates in the lines
  stored: { round: string; now: "same" | "replaced" | "not_mentioned" }[];
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const same = (a: string | null | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

// null: nothing in it to go by, so what we hold stays as it is
export function newRounds(held: Round[], said: DatesSaid, printed: Printed[], today: string): Round[] | null {
  const real = said.rounds.filter((r) => ISO.test(r.date) && r.round.trim() && prints(printed, r.date));
  if (!real.some((r) => r.date >= today)) return null;
  const verdict = (r: Round) => said.stored.find((s) => same(r.round, s.round))?.now ?? "not_mentioned";
  const kept = held
    // one the page has moved goes: the new day is among the rounds it printed
    .filter((r) => verdict(r) !== "replaced" && !real.some((x) => x.date === r.date && same(r.round, x.round)))
    // still ahead, and nowhere on the page any more: it stays, as one to check (lib/deadline reads "unconfirmed")
    .map((r) => (ISO.test(r.date ?? "") && r.date! >= today && verdict(r) !== "same" && !prints(printed, r.date!) && !/unconfirmed/i.test(r.notes ?? "") ? { ...r, notes: [r.notes, `Unconfirmed: not on the page on ${today}.`].filter(Boolean).join(" ") } : r));
  return [...real.map((r) => ({ round: r.round.trim(), date: r.date, intake: r.intake.trim(), funding_priority: r.funding_priority, notes: r.notes.trim() })), ...kept].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
}

// did anything that matters change? the same days under the same names is the same list
export const changed = (a: Round[], b: Round[]): boolean => {
  const key = (rs: Round[]) => rs.map((r) => `${(r.round ?? "").trim().toLowerCase()}|${r.date ?? ""}`).sort().join("\n");
  return key(a) !== key(b);
};
