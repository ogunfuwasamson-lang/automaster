import { Check } from "lucide-react";
import type { MoneyView } from "@/lib/move-money";
import { DayTile, softClass } from "@/components/ui/soft";

// the Money tab's two pictures: the first year as one bar (who covers what, and what's still to find), and everything
// due with its date and amount, so the family can plan the transfers

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export function YearBar({ year, school }: { year: MoneyView["year"]; school: string }) {
  if (year.total == null) return <p className="text-[16px] leading-[1.45] text-muted">Your agents are adding up tuition, living costs and aid from the school&apos;s pages.</p>;
  const t = year.total;
  const budget = Math.max(0, Math.min(year.budget, t - year.aid));
  const pledges = Math.max(0, Math.min(year.pledges, t - year.aid - budget));
  const gap = Math.max(0, year.gap ?? t - year.aid - budget - pledges);
  const parts = [
    { key: "aid", label: `From ${school}`, value: year.aid, color: "bg-go" },
    { key: "budget", label: "Your own budget", value: budget, color: "bg-foreground" },
    { key: "pledges", label: "Promised by others", value: pledges, color: "bg-[#6a5bd0]" },
    { key: "gap", label: "Still to find", value: gap, color: "bg-signal" },
  ].filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-7 gap-1 overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${usd(p.value)}`).join(", ")}>
        {parts.map((p) => (
          <span key={p.key} className={p.color} style={{ width: `${(p.value / t) * 100}%` }} />
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-12">
        {parts.map((p) => (
          <div key={p.key}>
            <dt className="flex items-center gap-2 text-[15.5px] text-muted">
              <span className={`size-2.5 rounded-full ${p.color}`} aria-hidden />
              {p.label}
            </dt>
            <dd className={`mt-1 font-serif text-[30px] leading-none tabular ${p.key === "gap" ? "text-signal" : ""}`}>{usd(p.value)}</dd>
          </div>
        ))}
      </dl>
      {gap === 0 && <p className="mt-4 text-[16px] font-semibold text-go">Your first year looks covered.</p>}
    </div>
  );
}

export function DueList({ rows, today }: { rows: MoneyView["rows"]; today: string }) {
  return (
    <ol className={`${softClass} px-4 md:px-5`}>
      {rows.map((r, n) => {
        const past = !r.done && !!r.date && r.date < today;
        return (
          <li key={r.key} className={`flex items-center gap-4 py-3.5 ${n ? "border-t border-soft-line" : ""}`}>
            {r.done ? (
              <span className="grid h-[52px] w-[46px] shrink-0 place-items-center">
                <span className="grid size-8 place-items-center rounded-full bg-go text-white dark:text-neutral-950">
                  <Check className="size-[18px]" strokeWidth={3} aria-label="Paid" />
                </span>
              </span>
            ) : r.date ? (
              <DayTile day={r.date} />
            ) : (
              <span className="grid h-[52px] w-[46px] shrink-0 place-items-center text-[15px] text-muted">Later</span>
            )}
            <span className="min-w-0 flex-1">
              <span className={`block text-[16.5px] font-semibold leading-[1.25] ${r.done ? "text-muted" : ""}`}>{r.what}</span>
              <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">
                {past ? <span className="font-semibold text-stop">Late. </span> : null}
                {r.note}
              </span>
            </span>
            <span className={`shrink-0 text-right ${/\d/.test(r.amount) ? `max-w-[104px] font-serif leading-tight tabular sm:max-w-none ${r.amount.length > 9 ? "text-[17px] sm:text-[20px]" : "text-[20px]"} ${r.done ? "text-muted" : ""}` : "max-w-[92px] text-[15px] leading-[1.3] text-muted"}`}>{r.amount}</span>
          </li>
        );
      })}
    </ol>
  );
}
