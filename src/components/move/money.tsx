import { Check } from "lucide-react";
import type { MoneyView } from "@/lib/move-money";

// the Money tab's two pictures (redesign, 4 dec 2026): the first year as one bar (who covers what, and what's still to
// find), and everything due with its date and amount, so the family can plan the transfers

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function YearBar({ year, school }: { year: MoneyView["year"]; school: string }) {
  if (year.total == null) return <p className="text-[14px] text-muted">Your agents are adding up tuition, living costs and aid from the school&apos;s pages.</p>;
  const t = year.total;
  const budget = Math.max(0, Math.min(year.budget, t - year.aid));
  const pledges = Math.max(0, Math.min(year.pledges, t - year.aid - budget));
  const gap = Math.max(0, year.gap ?? t - year.aid - budget - pledges);
  const parts = [
    { key: "aid", label: `Aid from ${school}`, value: year.aid, color: "bg-go" },
    { key: "budget", label: "Your own budget", value: budget, color: "bg-foreground" },
    { key: "pledges", label: "Pledges", value: pledges, color: "bg-brand" },
    { key: "gap", label: "Still to find", value: gap, color: "bg-signal" },
  ].filter((p) => p.value > 0);
  return (
    <div className="space-y-4">
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" role="img" aria-label={parts.map((p) => `${p.label} ${usd(p.value)}`).join(", ")}>
        {parts.map((p) => (
          <span key={p.key} className={p.color} style={{ width: `${(p.value / t) * 100}%` }} />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {parts.map((p) => (
          <div key={p.key}>
            <dt className="flex items-center gap-1.5 text-[13px] text-neutral-600 dark:text-neutral-400">
              <span className={`size-2.5 rounded-sm ${p.color}`} aria-hidden />
              {p.label}
            </dt>
            <dd className={`mt-0.5 font-serif text-[22px] tabular ${p.key === "gap" ? "text-signal" : ""}`}>{usd(p.value)}</dd>
          </div>
        ))}
      </dl>
      {gap === 0 && <p className="text-[14px] font-medium text-go">Your first year looks covered.</p>}
    </div>
  );
}

export function DueList({ rows, today }: { rows: MoneyView["rows"]; today: string }) {
  return (
    <ol>
      {rows.map((r) => {
        const past = !r.done && !!r.date && r.date < today;
        return (
          <li key={r.key} className={`flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/70 py-3 first:border-t-0 ${r.done ? "opacity-60" : ""}`}>
            <span className="flex w-12 shrink-0 flex-col leading-tight">
              {r.date ? (
                <>
                  <span className={`text-[20px] font-bold tabular ${past ? "text-stop" : ""}`}>{Number(r.date.slice(8, 10))}</span>
                  <span className="font-mono text-[11px] text-muted uppercase">{MON[Number(r.date.slice(5, 7)) - 1]}</span>
                </>
              ) : (
                <span className="text-[13px] text-muted">Later</span>
              )}
            </span>
            <span className="min-w-[200px] flex-1">
              <span className="flex items-center gap-1.5 text-[14.5px] font-semibold">
                {r.done && <Check className="size-4 text-go" aria-label="Done" />}
                {r.what}
              </span>
              <span className="block text-[13px] text-muted">{r.note}</span>
            </span>
            <span className="ml-auto shrink-0 text-right font-serif text-[18px] tabular">{r.amount}</span>
          </li>
        );
      })}
    </ol>
  );
}
