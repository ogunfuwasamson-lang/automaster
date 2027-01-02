import { Check } from "lucide-react";
import { softClass } from "@/components/ui/soft";
import type { MoveTask, Owner } from "@/lib/move-plan";

// the road from today to the first day (redesign, 4 dec 2026): every part of the move on one timeline, month by
// month, with who owns each step. it reads left to right on a wide screen and top to bottom on a phone

export const OWNER_DOT: Record<Owner, string> = { you: "bg-brand", agents: "bg-[#6a5bd0]", school: "bg-[#0a7d8c]", embassy: "bg-[#b07a10]" };
export const OWNER_NAME: Record<Owner, string> = { you: "You", agents: "Your agents", school: "The school", embassy: "The embassy" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Stop = { key: string; day: number; title: string; owner: Owner; state: MoveTask["state"] | "milestone"; today?: boolean; from?: string }; // from: the month of a date carried into this one

export function Road({ tasks, today, land, city }: { tasks: MoveTask[]; today: string; land: string | null; city: string }) {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10);
  // the steps, not the running notes (the gap, the weekly picks), and what was done lately rather than early
  const dated = tasks.filter((t) => t.due && t.key !== "funding.gap" && t.key !== "arrival.events" && (t.state !== "done" || (t.due >= since && t.due <= today)));
  const items: (Stop & { due: string })[] = dated.map((t) => ({ key: t.key, due: t.due!, day: Number(t.due!.slice(8, 10)), title: t.title, owner: t.owner, state: t.state }));
  if (land) items.push({ key: "land", due: land, day: Number(land.slice(8, 10)), title: `Land in ${city}`, owner: "you", state: "milestone" });
  items.sort((a, b) => a.due.localeCompare(b.due) || (a.state === "milestone" ? -1 : 0));

  // months from this one to the last, with today's marker in its place
  const months = new Map<string, Stop[]>();
  const ym = today.slice(0, 7);
  months.set(ym, []);
  let marked = false;
  for (const it of items) {
    const m = it.due < today && it.due.slice(0, 7) < ym ? ym : it.due.slice(0, 7);
    if (m !== it.due.slice(0, 7)) it.from = MONTHS[Number(it.due.slice(5, 7)) - 1].slice(0, 3);
    if (!months.has(m)) months.set(m, []);
    if (!marked && it.due >= today) {
      months.get(ym)!.push({ key: "today", day: Number(today.slice(8, 10)), title: "Today", owner: "you", state: "milestone", today: true });
      marked = true;
    }
    months.get(m)!.push(it);
  }
  if (!marked) months.get(ym)!.push({ key: "today", day: Number(today.slice(8, 10)), title: "Today", owner: "you", state: "milestone", today: true });
  const year = today.slice(0, 4);
  const list = [...months].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="-mb-3 gap-3 sm:columns-2 lg:columns-3">
      {list.map(([m, stops]) => (
        <div key={m} className={`${softClass} mb-3 break-inside-avoid px-5 pb-3 pt-4`}>
          <h3 className="font-serif text-[23px] leading-tight">
            {MONTHS[Number(m.slice(5, 7)) - 1]}
            {m.slice(0, 4) !== year ? ` ${m.slice(0, 4)}` : ""}
          </h3>
          <ol className="mt-1.5">
            {stops.map((s) =>
              s.today ? (
                <li key="today" className="py-2">
                  <span className="inline-flex min-h-8 items-center rounded-full bg-ink px-3.5 text-[14.5px] font-semibold text-on-ink">Today</span>
                </li>
              ) : (
                <li key={s.key} className={`flex items-start gap-3 py-2 ${s.state === "waiting" ? "text-muted" : ""}`}>
                  <span className={`w-8 shrink-0 text-[17px] font-bold leading-[1.3] tabular ${s.state === "late" ? "text-stop" : s.state === "done" ? "text-muted" : ""}`}>
                    {s.day}
                    {s.from && <span className="block text-[14px] font-normal leading-none text-muted">{s.from}</span>}
                  </span>
                  <span className="min-w-0 flex-1 text-[16px] leading-[1.35]">
                    {s.state === "done" ? <Check className="mr-1.5 inline size-4 -translate-y-px text-go" strokeWidth={3} role="img" aria-label="Done" /> : <span className={`mr-2 inline-block size-2 -translate-y-px rounded-full ${OWNER_DOT[s.owner]} ${s.state === "waiting" ? "opacity-50" : ""}`} aria-hidden />}
                    <span className="sr-only">{OWNER_NAME[s.owner]}: </span>
                    <span className={s.state === "done" ? "text-muted" : s.state === "milestone" ? "font-[650]" : ""}>{s.title}</span>
                  </span>
                </li>
              ),
            )}
          </ol>
        </div>
      ))}
    </div>
  );
}

export function OwnerKey() {
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-muted">
      {(Object.keys(OWNER_NAME) as Owner[]).map((o) => (
        <span key={o} className="inline-flex items-center gap-2">
          <span className={`size-2 rounded-full ${OWNER_DOT[o]}`} aria-hidden />
          {OWNER_NAME[o]}
        </span>
      ))}
    </span>
  );
}
