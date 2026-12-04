import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { MoveData } from "@/lib/move-data";
import type { MoveTask } from "@/lib/move-plan";
import { offerViews } from "@/lib/move-view";
import { TILE_LABEL, dueLabel, trackTiles, type TileStatus } from "@/lib/move-ui";
import { OfferCompare } from "@/components/move/offer-compare";
import { Flaps } from "@/components/move/boarding-pass";
import { AgentsFeed } from "@/components/move/agents-feed";
import { ThisWeek } from "@/components/move/this-week";

// the dashboard's lead card after an admission (redesign, 4 dec 2026, from the approved mockup): before an offer is
// accepted, the offers side by side; after, one card for the whole move: where they're going and the days left, the
// one thing that matters this week, what the agents did, and each part of the move with its status. the application
// map folds away once an offer is accepted (components/move/apps-line), so the home screen has one picture of progress

const PILL: Record<TileStatus, string> = { late: "bg-stop/10 text-stop", needs: "bg-signal/10 text-signal", later: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400", ok: "bg-go/10 text-go" };

const target = (t: MoveTask) => ((t.cta === "Open the official page" || t.cta === "Read the rules") && t.official ? { href: t.official, external: true } : { href: t.href ?? "/move" });

export function MovePanel({ m, from }: { m: MoveData; from?: string | null }) {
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
  const [top, ...rest] = p.next;
  const soon = new Date(Date.parse(`${m.today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const weekly = p.next.some((t) => t.state === "late" || (!!t.due && t.due <= soon));
  const priced = m.trips.flights.filter((f) => f.price != null && f.source !== "links").sort((a, b) => Number(a.price) - Number(b.price))[0];
  const cheapest = priced ? `${(priced.currency ?? "USD").toUpperCase() === "USD" ? "$" : `${priced.currency} `}${Math.round(Number(priced.price)).toLocaleString("en-US")}` : null;
  const tiles = trackTiles({ plan: p, today: m.today, gapUsd: m.gapUsd, cheapest, homeAirport: m.settings?.home_airport ?? null, city, events: m.city.events.length });
  const dates = [p.arriveBy ? `Land by ${dueLabel(p.arriveBy).replace(/^\w+ /, "")}` : null, p.startDate ? `first class ${dueLabel(p.startDate).replace(/^\w+ /, "")}` : null].filter(Boolean).join(", ");

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card" aria-labelledby="move-head">
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-4 bg-board px-5 py-5 text-flap sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-[11px] tracking-[0.14em] text-flap/60 uppercase">Your move</p>
          <h2 id="move-head" className="mt-1 font-serif text-[28px] leading-tight sm:text-[30px]">
            {from ? `${from} to ${city}` : `To ${city}`}
          </h2>
          {dates && <p className="mt-0.5 text-[14px] text-flap/75">{dates.charAt(0).toUpperCase() + dates.slice(1)}.</p>}
        </div>
        {days != null && days >= 0 && <Flaps days={days} size="sm" />}
        <Link href="/move" className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-4 text-[14px] font-semibold text-neutral-900 transition-opacity hover:opacity-90">
          Your whole plan <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <div className="flex flex-wrap gap-x-7 gap-y-5 p-5 sm:px-6">
        <div className="min-w-0 flex-[999_1_400px] space-y-2.5">
          <h3 className="label-mono">{weekly ? "This week" : "Next for you"}</h3>
          {top ? (
            <ThisWeek applicationId={d.id} tasks={[{ ...top, go: target(top) }]} today={m.today} />
          ) : (
            <p className="text-[14px] text-muted">Nothing needs you right now. Your agents tell you the moment something does.</p>
          )}
          {rest.length > 0 && (
            <ul>
              {rest.map((t) => (
                <li key={t.key} className="border-t border-line/70">
                  <Link href={t.href ?? "/move"} className="flex min-h-11 items-center justify-between gap-3 py-2 text-[14px] hover:opacity-80">
                    <span>{t.title}</span>
                    {t.due && <span className={`shrink-0 text-[12px] ${t.state === "late" ? "font-semibold text-stop" : "text-muted"}`}>{dueLabel(t.due)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 flex-[1_1_280px] space-y-1">
          <h3 className="label-mono">Your agents did</h3>
          <AgentsFeed feed={m.feed} onIt={m.feed.length ? [] : p.agentsOn.map((t) => t.title)} limit={3} bare />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.track} href={`/move#${t.hash}`} className="flex flex-col gap-1 bg-surface px-5 py-4 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900">
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold">{t.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${PILL[t.status]}`}>{TILE_LABEL[t.status]}</span>
            </span>
            <span className="font-serif text-[19px] leading-snug">{t.main}</span>
            <span className="line-clamp-2 text-[13px] text-muted">{t.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
