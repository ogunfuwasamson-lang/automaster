import { Check, Lock } from "lucide-react";
import type { MoveTask, Owner } from "@/lib/move-plan";

// the road from today to the first day (redesign, 4 dec 2026): every part of the move on one timeline, month by
// month, with who owns each step. it reads left to right on a wide screen and top to bottom on a phone

export const OWNER_DOT: Record<Owner, string> = { you: "bg-brand", agents: "bg-neutral-400", school: "bg-teal-700", embassy: "bg-stone-500" };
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
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {list.map(([m, stops]) => (
        <div key={m} className="rounded-2xl border border-line bg-surface p-4 pb-2 shadow-card">
          <h3 className="label-mono mb-1 !text-neutral-600 dark:!text-neutral-400">
            {MONTHS[Number(m.slice(5, 7)) - 1]}
            {m.slice(0, 4) !== year ? ` ${m.slice(0, 4)}` : ""}
          </h3>
          <ol>
            {stops.map((s) =>
              s.today ? (
                <li key="today" className="py-1.5">
                  <span className="inline-block rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-bold text-background">Today, {s.day} {MONTHS[Number(today.slice(5, 7)) - 1].slice(0, 3)}</span>
                </li>
              ) : (
                <li key={s.key} className={`flex items-start gap-2.5 border-t border-line/60 py-2 ${s.state === "waiting" ? "opacity-60" : ""}`}>
                  <span className={`flex w-7 shrink-0 flex-col text-[14px] leading-tight font-bold tabular ${s.state === "late" ? "text-stop" : s.state === "done" ? "text-muted" : ""}`}>
                    {s.day}
                    {s.from && <span className="font-mono text-[10px] font-normal text-muted uppercase">{s.from}</span>}
                  </span>
                  <span className="flex min-w-0 flex-1 items-start gap-2">
                    {s.state === "done" ? <Check className="mt-[3px] size-3.5 shrink-0 text-go" role="img" aria-label="Done" /> : s.state === "waiting" ? <Lock className="mt-[3px] size-3.5 shrink-0 text-muted" role="img" aria-label="Later" /> : <span className={`mt-[6px] size-2 shrink-0 rounded-full ${OWNER_DOT[s.owner]}`} title={OWNER_NAME[s.owner]} aria-hidden />}
                    <span className="sr-only">{OWNER_NAME[s.owner]}: </span>
                    <span className={`line-clamp-2 text-[13.5px] leading-snug ${s.state === "done" ? "text-muted line-through decoration-neutral-300" : s.state === "milestone" ? "font-semibold" : ""}`}>{s.title}</span>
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
    <span className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-neutral-700 dark:text-neutral-300">
      {(Object.keys(OWNER_NAME) as Owner[]).map((o) => (
        <span key={o} className="inline-flex items-center gap-1.5">
          <span className={`size-2 rounded-full ${OWNER_DOT[o]}`} aria-hidden />
          {OWNER_NAME[o]}
        </span>
      ))}
    </span>
  );
}
