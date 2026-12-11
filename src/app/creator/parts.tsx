import type { ReactNode } from "react";
import { TERMS, pilotEarnings, pilotProgress, usd, weeksOf } from "@/lib/creator-terms";

// the creator studio's building blocks (server-rendered)

export function Box({ title, note, action, children, className = "" }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-6 ${className}`}>
      {title ? (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="font-serif text-[20px] leading-snug">{title}</h2>
            {note ? <p className="mt-0.5 text-[13.5px] text-muted">{note}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: ReactNode; tone?: "go" | "signal" }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-card">
      <p className="truncate text-[12.5px] text-muted">{label}</p>
      <p className={`mt-1 font-serif text-[26px] leading-none tabular-nums ${tone === "go" ? "text-go" : tone === "signal" ? "text-signal" : ""}`}>{value}</p>
      {sub ? <p className="mt-1.5 text-[12.5px] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

// qualified sign-ups this month: where pay starts, where the bonus starts (a mark for every bonus step), and the target
// onboarded students so far against the pilot's two milestones: the bonus at TERMS.bonusAt, and the cap on onboarding
// pay (after which first packs still pay)
export function PilotMeter({ onboarded, packs }: { onboarded: number; packs: number }) {
  const p = pilotProgress(onboarded);
  const top = Math.max(p.capAt, onboarded);
  const at = (n: number) => `${(n / top) * 100}%`;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p>
          <span className="font-serif text-[56px] leading-none tabular-nums tracking-[-0.02em] sm:text-[64px]">{onboarded.toLocaleString()}</span>
          <span className="ml-2 text-[15px] text-muted">student{onboarded === 1 ? "" : "s"} onboarded through your links</span>
        </p>
        <p className="text-[14px] text-muted">
          {!p.bonusEarned ? (
            <>
              <span className="font-medium text-foreground">{p.toBonus.toLocaleString()} more</span> for your {usd(TERMS.bonusUsd)} bonus
            </>
          ) : !p.capped ? (
            <>
              Bonus earned. <span className="font-medium text-foreground">{p.toCap.toLocaleString()} more</span> until onboarding pay reaches its {usd(TERMS.onboardCapUsd)} cap
            </>
          ) : (
            <>Onboarding pay has reached its {usd(TERMS.onboardCapUsd)} cap. First packs still pay {usd(TERMS.packUsd)} each.</>
          )}
          {packs ? <> · {packs.toLocaleString()} first pack{packs === 1 ? "" : "s"} bought</> : null}
        </p>
      </div>
      <div className="relative mt-5" role="img" aria-label={`${onboarded} students onboarded. The bonus comes at ${TERMS.bonusAt}; onboarding pay stops at ${p.capAt}.`}>
        <div className="h-3 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
          <div className={`h-full rounded-full transition-[width] duration-700 ${p.bonusEarned ? "bg-brand" : "bg-brand/55"}`} style={{ width: `${Math.min(1, onboarded / top) * 100}%` }} />
        </div>
        <span className="absolute top-0 h-3 w-[3px] -translate-x-1/2 bg-surface" style={{ left: at(TERMS.bonusAt) }} aria-hidden />
        <div className="relative mt-2 h-4 text-[11.5px] tabular-nums text-muted" aria-hidden>
          <span className="absolute left-0">0</span>
          <span className={`absolute -translate-x-1/2 whitespace-nowrap ${!p.bonusEarned ? "font-semibold text-foreground" : ""}`} style={{ left: at(TERMS.bonusAt) }}>
            {TERMS.bonusAt}
            <span className="hidden md:inline"> bonus</span>
          </span>
          <span className={`absolute right-0 whitespace-nowrap ${p.bonusEarned ? "font-semibold text-foreground" : ""}`}>
            {p.capAt.toLocaleString()}
            <span className="hidden md:inline"> cap</span>
          </span>
        </div>
      </div>
      <p className="mt-3 text-[12.5px] text-muted">
        {usd(TERMS.onboardUsd)} for every student who signs up through your link, uploads a CV and finishes their profile, up to {usd(TERMS.onboardCapUsd)}. {usd(TERMS.packUsd)} more when one of them buys their first application pack within {TERMS.packWindowDays} days, with no cap. Everything is held for {TERMS.holdDays} days before you can withdraw it.
      </p>
    </div>
  );
}

// from a visit to a qualified sign-up, this month
export function Funnel({ steps }: { steps: [string, number, string][] }) {
  const top = Math.max(1, steps[0]?.[1] ?? 1);
  return (
    <ol className="space-y-3.5">
      {steps.map(([label, n, hint], i) => {
        const prev = i ? steps[i - 1][1] : null;
        return (
          <li key={label}>
            <div className="flex items-baseline justify-between gap-3 text-[14px]">
              <span className="font-medium">{label}</span>
              <span className="tabular-nums">
                {n.toLocaleString()}
                {prev !== null ? <span className="ml-2 text-[12.5px] text-muted">{prev ? `${Math.round((n / prev) * 100)}%` : "0%"}</span> : null}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
              <div className={`h-full rounded-full ${i === steps.length - 1 ? "bg-brand" : "bg-foreground/70"}`} style={{ width: `${(n / top) * 100}%` }} />
            </div>
            <p className="mt-1 text-[12px] text-muted">{hint}</p>
          </li>
        );
      })}
    </ol>
  );
}

// what a month pays at each step: nothing below the pay floor, then every qualified sign-up, then a bonus for every
// what the pilot pays at a few sizes, onboarding and bonus only: first packs add TERMS.packUsd each on top
export function PilotLadder({ onboarded }: { onboarded: number }) {
  const rows = [10, TERMS.bonusAt - 1, TERMS.bonusAt, 50, 100, pilotProgress(0).capAt];
  return (
    <table className="w-full text-[14px] tabular-nums">
      <thead>
        <tr className="text-left text-[12px] text-muted">
          <th className="pb-2 pl-2 font-medium">Students onboarded</th>
          <th className="pb-2 text-right font-medium">Onboarding</th>
          <th className="pb-2 text-right font-medium">Bonus</th>
          <th className="pb-2 pr-2 text-right font-medium">Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((q, i) => {
          const here = onboarded >= q && (i === rows.length - 1 || onboarded < rows[i + 1]);
          const bonus = q >= TERMS.bonusAt ? TERMS.bonusUsd : 0;
          return (
            <tr key={q} className={`border-t border-line ${here ? "bg-brand/[0.07] font-medium" : ""}`}>
              <td className="py-2 pl-2">
                {q.toLocaleString()}
                {q === TERMS.bonusAt ? <span className="ml-1.5 text-[12px] text-muted">bonus</span> : null}
                {i === rows.length - 1 ? <span className="ml-1.5 text-[12px] text-muted">cap</span> : null}
                {here ? <span className="ml-1.5 text-[12px] text-brand">you</span> : null}
              </td>
              <td className="py-2 text-right">{usd(pilotEarnings(q, 0) - bonus)}</td>
              <td className="py-2 text-right text-muted">{bonus ? usd(bonus) : "·"}</td>
              <td className="py-2 pr-2 text-right">{usd(pilotEarnings(q, 0))}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function WeekDots({ month, days, today }: { month: string; days: string[]; today: string }) {
  const weeks = weeksOf(month);
  return (
    <ul className="grid grid-cols-2 gap-2 sm:[grid-template-columns:repeat(var(--weeks),minmax(0,1fr))]" style={{ ["--weeks" as string]: weeks.length }}>
      {weeks.map((w, i) => {
        const n = days.filter((d) => d >= w.from && d <= w.to).length;
        // a week that hasn't ended yet isn't missed
        const open = w.to >= today;
        const now = w.from <= today && today <= w.to;
        return (
          <li key={w.from} className={`rounded-2xl border px-3 py-2.5 ${n ? "border-go/30 bg-go/[0.06]" : open ? "border-dashed border-line" : "border-signal/30 bg-signal/[0.05]"}`}>
            <p className="text-[12px] text-muted">Week {i + 1}</p>
            <p className={`mt-0.5 text-[13.5px] font-medium ${n ? "text-go" : open ? "text-muted" : "text-signal"}`}>{n ? `${n} video${n === 1 ? "" : "s"}` : now ? "This week" : open ? "Coming up" : "No video"}</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {Number(w.from.slice(8))}–{Number(w.to.slice(8))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function StatusPill({ status }: { status: string }) {
  const t: Record<string, [string, string]> = {
    qualified: ["Qualified", "bg-go/10 text-go"],
    pending: ["In progress", "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"],
    duplicate: ["Duplicate", "bg-signal/10 text-signal"],
    rejected: ["Not counted", "bg-stop/10 text-stop"],
    submitted: ["Submitted", "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"],
    approved: ["Approved", "bg-go/10 text-go"],
    paid: ["Paid", "bg-go/10 text-go"],
    waiting: ["On its way", "bg-signal/10 text-signal"],
    changes: ["Needs changes", "bg-signal/10 text-signal"],
    declined: ["Not paid", "bg-stop/10 text-stop"],
  };
  const [label, cls] = t[status] ?? [status, "bg-neutral-100 text-neutral-600"];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-lg px-2 py-0.5 text-[12px] font-semibold ${cls}`}>{label}</span>;
}

export const shortDay = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: iso.length === 10 ? "UTC" : "Africa/Lagos" });
