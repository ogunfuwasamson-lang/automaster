import Link from "next/link";
import { ArrowRight, Bot, Plane } from "lucide-react";
import type { MoveData } from "@/lib/move-data";
import { offerViews } from "@/lib/move-view";
import { TaskList } from "@/components/move/task-list";
import { OfferCompare } from "@/components/move/offer-compare";

// the dashboard's lead card after an admission (founder, 4 dec 2026: proactive, clear): before an offer is accepted,
// the offers side by side with their reply dates; after, the countdown to landing, how far each part of the move
// has come, the next things for the applicant, and what the agents are doing about the rest
export function MovePanel({ m }: { m: MoveData }) {
  const p = m.plan;
  const d = m.destination;
  const confirmed = m.offers.rows.filter((r) => r.verified && (r.status === "admitted" || r.status === "accepted"));
  if (!d || !p) return null;

  if (!p.accepted) {
    if (!confirmed.length) return null;
    return (
      <section className="rounded-2xl border border-brand/25 bg-surface p-5 shadow-card sm:p-6" aria-labelledby="offers-head">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="label-mono">Your admissions</p>
            <h2 id="offers-head" className="mt-1 font-serif text-[22px] leading-snug sm:text-[24px]">
              {confirmed.length > 1 ? `${confirmed.length} offers: choose where you're going` : "Accept your offer and your agents plan the move"}
            </h2>
          </div>
          <Link href="/move#offers" className="text-[13px] font-bold text-brand hover:underline">
            Compare in full
          </Link>
        </div>
        <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} compact />
      </section>
    );
  }

  const city = m.settings?.city || d.city || d.school.split(",")[0];
  const days = p.countdown?.days ?? null;
  return (
    <section className="rounded-2xl border border-go/25 bg-surface p-5 shadow-card sm:p-6" aria-labelledby="move-head">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-go">
            <Plane className="size-3.5" aria-hidden />
            Your move
          </p>
          <h2 id="move-head" className="mt-1 font-serif text-[24px] leading-snug sm:text-[28px]">
            {days != null && days > 0 ? `${city} in ${days} day${days === 1 ? "" : "s"}` : days === 0 ? `You land in ${city} today` : `Your plan for ${city}`}
          </h2>
          <p className="mt-0.5 text-[14px] text-muted">
            {d.programme} at {d.school.split(",")[0]}
            {p.startDate ? `, starting ${new Date(`${p.startDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}` : ""}
          </p>
        </div>
        <Link href="/move" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-foreground px-4 text-[14px] font-medium text-background transition-opacity hover:opacity-90">
          Your whole plan <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {p.tracks.map((t) => {
          const pct = t.total ? Math.round((t.done / t.total) * 100) : 0;
          return (
            <Link key={t.id} href={`/move#${t.id === "settle" ? "settle" : t.id}`} className="rounded-xl border border-line p-3 transition-colors hover:border-neutral-300 dark:hover:border-neutral-700">
              <span className="block text-[12.5px] font-medium">{t.label}</span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" role="progressbar" aria-label={t.label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <span className="block h-full rounded-full bg-go transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </span>
              <span className="mt-1 block text-[11.5px] text-muted tabular">
                {t.done} of {t.total} done
              </span>
            </Link>
          );
        })}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Next for you</h3>
          {p.next.length ? <TaskList applicationId={d.id} tasks={p.next} today={m.today} compact /> : <p className="py-3 text-[14px] text-muted">Nothing needs you right now. Your agents tell you the moment something does.</p>}
        </div>
        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">Your agents are on it</h3>
          {p.agentsOn.length ? (
            <ul className="divide-y divide-dashed divide-line">
              {p.agentsOn.slice(0, 4).map((t) => (
                <li key={t.key} className="flex items-start gap-3 py-3">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-neutral-100 dark:bg-neutral-800" aria-hidden>
                    <Bot className="size-3 animate-pulse" />
                  </span>
                  <span className="text-[14px] leading-snug">{t.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-3 text-[14px] text-muted">Everything they can do for now is done.</p>
          )}
        </div>
      </div>
    </section>
  );
}
