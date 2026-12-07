import Link from "next/link";
import type { ReactNode } from "react";
import { dot, toneText, type Tone } from "./views";

// pieces of the redesigned console (7 dec 2026) that more than one view uses: the health tiles, the attention list,
// small trend bars and a big card title.

export type Tile = { label: string; value: string; tone?: Tone; href?: string; title?: string };

// what's working and what isn't, one tile each, in a strip
export function HealthTiles({ items }: { items: Tile[] }) {
  return (
    <section aria-label="Health" className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] overflow-hidden rounded-[14px] border border-line bg-surface shadow-card">
      {items.map((t) => {
        const body = (
          <>
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${dot(t.tone)}`} />
            <span className="min-w-0">
              <span className="block text-[12.5px] text-muted">{t.label}</span>
              <span className={`block text-[14px] font-medium ${t.tone === "stop" || t.tone === "signal" ? toneText(t.tone) : ""}`}>{t.value}</span>
            </span>
          </>
        );
        const cls = "flex items-start gap-2.5 border-b border-r border-line/70 px-4 py-3.5";
        return t.href ? (
          <Link key={t.label} href={t.href} title={t.title} className={`${cls} transition hover:bg-neutral-50 dark:hover:bg-neutral-900`}>
            {body}
          </Link>
        ) : (
          <div key={t.label} title={t.title} className={cls}>
            {body}
          </div>
        );
      })}
    </section>
  );
}

export type Item = { title: string; detail?: ReactNode; href?: string; action?: string };
export type Group = { label: string; tone: Tone; items: Item[] };

// the work waiting for the operator, in groups (broken, waiting on you, worth a look), one button each
export function AttentionList({ groups, empty }: { groups: Group[]; empty: string }) {
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return <p className="px-4 py-4 text-[13.5px] text-muted">{empty}</p>;
  return (
    <div>
      {shown.map((g) => (
        <div key={g.label} className="pb-1 pt-2.5">
          <p className={`flex items-center gap-2 px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] ${g.tone ? toneText(g.tone) : "text-muted"}`}>
            <span aria-hidden className={`size-2 rounded-full ${dot(g.tone)}`} />
            {g.label} · {g.items.length}
          </p>
          <ul>
            {g.items.map((it, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-line/70 px-4 py-3">
                <div className="min-w-0 flex-[1_1_20rem]">
                  <p className="text-[14.5px] font-semibold">{it.title}</p>
                  {it.detail ? <p className="mt-0.5 text-[13px] text-muted">{it.detail}</p> : null}
                </div>
                {it.href && it.action ? (
                  <Link href={it.href} className="tap inline-flex min-h-9 shrink-0 items-center rounded-[9px] border border-line bg-surface px-3.5 text-[13px] font-medium transition hover:border-foreground/40">
                    {it.action}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// a handful of bars for a trend inside a stat (values in time order)
export function MiniBars({ values, tone, label }: { values: number[]; tone?: Tone; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(0, ...values);
  const fill = tone === "go" ? "bg-go" : tone === "stop" ? "bg-stop" : "bg-foreground";
  return (
    <span role="img" aria-label={label} className="flex h-7 items-end gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className={`w-[5px] rounded-sm ${v ? fill : "bg-neutral-200 dark:bg-neutral-800"}`} style={{ height: `${v && max ? Math.max(12, (v / max) * 100) : 10}%` }} />
      ))}
    </span>
  );
}

// a stat with its trend, for the home page's "at a glance"
export function TrendStat({ label, value, sub, tone, bars }: { label: string; value: string; sub?: string; tone?: Tone; bars?: number[] }) {
  return (
    <div className="rounded-[10px] border border-line/70 bg-background px-3 pb-2.5 pt-3">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="mt-1 flex items-end justify-between gap-2">
        <span className="font-serif text-[28px] leading-none tabular-nums">{value}</span>
        {bars ? <MiniBars values={bars} tone={tone === "go" ? "go" : undefined} label={`${label} over the period`} /> : null}
      </dd>
      {sub ? <dd className={`mt-1.5 text-[12.5px] ${toneText(tone) || "text-muted"}`}>{sub}</dd> : null}
    </div>
  );
}

// a section's big title and the line under it, with buttons on the right
export function PageTitle({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-[1_1_30rem]">
        <h1 className="font-serif text-[32px] font-medium leading-[1.1] sm:text-[38px]">{title}</h1>
        {sub ? <p className="mt-1.5 text-[14px] text-muted">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

// a white card with a serif title (a lighter panel for the dashboards)
export function Box({ title, note, action, children, className = "", id }: { title: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} aria-label={title} className={`min-w-0 rounded-[14px] border border-line bg-surface shadow-card ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pb-2 pt-4">
        <h2 className="font-serif text-[21px] font-medium leading-tight">{title}</h2>
        {note || action ? (
          <div className="flex flex-wrap items-baseline gap-x-3 text-[13px] text-muted">
            {note}
            {action}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
