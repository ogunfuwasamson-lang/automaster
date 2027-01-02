import Link from "next/link";
import { ArrowRight, Check, ChevronRight } from "lucide-react";
import { crestOf, NIGHT, roadAt, STEPS, STOPS, thingOf } from "@/lib/look-art";
import type { Part as P, Row as R, Side, Step } from "@/lib/home-screen";
import type { StageId } from "@/lib/journey-map";
import { Answer, ReportRow, SharpenRow } from "@/components/home/act";
import { SchoolCard } from "@/components/home/card";
import { Picture } from "@/components/home/picture";
import { Shelf } from "@/components/home/shelf";

const PILL = { you: "bg-signal/12 text-signal", ok: "bg-go/12 text-go", done: "bg-soft-line/60 text-muted" };

function SideOf({ side }: { side: Side }) {
  if (!side) return null;
  const { top, under, hot } = side;
  return (
    <span className="shrink-0 whitespace-nowrap text-right">
      {top && <span className={`block text-[16px] font-semibold tabular ${hot && !under ? "text-signal" : ""}`}>{top}</span>}
      {under && <span className={`block text-[14px] tabular ${hot ? "font-semibold text-signal" : "text-muted"}`}>{under}</span>}
    </span>
  );
}

function Words({ row }: { row: R }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[16.5px] font-semibold leading-[1.25] decoration-1 underline-offset-4 group-hover:underline [overflow-wrap:anywhere]">{row.title}</span>
      {(row.detail || row.due) && (
        <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">
          {row.detail}
          {row.due && (
            <>
              {row.detail ? ", " : ""}
              <span className={row.due.hot ? "font-semibold text-signal" : ""}>{row.due.text}</span>
            </>
          )}
        </span>
      )}
    </span>
  );
}

function Line({ row, first }: { row: R; first: boolean }) {
  const body = (
    <span className="flex items-stretch gap-3">
      <Picture picture={row.picture} />
      <span className={`flex min-h-[70px] min-w-0 flex-1 items-center gap-3 py-2.5 ${first ? "" : "border-t border-line"}`}>
        <Words row={row} />
        <SideOf side={row.side} />
      </span>
    </span>
  );
  if (row.decision)
    return (
      <div id={row.key} className="flex scroll-mt-24 items-stretch gap-3">
        <span className="pt-3.5">
          <Picture picture={row.picture} />
        </span>
        <div className={`min-w-0 flex-1 pb-3.5 pt-3.5 ${first ? "" : "border-t border-line"}`}>
          <p className="text-[16.5px] font-semibold leading-[1.25] [overflow-wrap:anywhere]">{row.title}</p>
          {row.detail && <p className="mt-0.5 text-[15px] leading-[1.35] text-muted">{row.detail}</p>}
          <div className="mt-2.5">
            <Answer decision={row.decision} />
          </div>
        </div>
      </div>
    );
  if (row.opens === "sharpen") return <SharpenRow>{body}</SharpenRow>;
  if (row.opens === "report") return <ReportRow>{body}</ReportRow>;
  if (!row.href) return body;
  if (row.away)
    return (
      <a href={row.href} target="_blank" rel="noreferrer" className="group block">
        {body}
      </a>
    );
  return (
    <Link href={row.href} className="group block">
      {body}
    </Link>
  );
}

function Rows({ rows, shown, from = 0, brief = false }: { rows: R[]; shown: number; from?: number; brief?: boolean }) {
  const rest = rows.length > shown + 1 ? rows.slice(shown) : []; // "show 1 more" takes as much room as the one
  return (
    <>
      <ul>
        {(rest.length ? rows.slice(0, shown) : rows).map((r, n) => (
          <li key={r.key} className={brief && n > 1 ? "max-md:hidden" : undefined}>
            <Line row={r} first={from + n === 0} />
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group/more">
          <summary className="flex min-h-12 cursor-pointer select-none list-none items-center border-t border-line text-[15px] font-semibold hover:underline group-open/more:hidden [&::-webkit-details-marker]:hidden">Show {rest.length} more</summary>
          <Rows rows={rest} shown={rest.length} from={shown} />
        </details>
      )}
    </>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="pb-2 pt-1">
      {steps.map((s) => (
        <li key={s.text} className="flex min-h-[54px] items-center gap-3.5">
          <span aria-hidden className={`relative grid size-7 shrink-0 place-items-center rounded-full ${s.state === "done" ? "bg-go/15 text-go" : s.state === "now" ? "bg-[#ffc968] text-[#3b2600]" : "bg-soft-line text-muted"}`}>
            {s.state === "done" ? <Check className="size-4" strokeWidth={2.6} /> : <span className={`size-2 rounded-full bg-current ${s.state === "now" ? "motion-safe:animate-pulse" : ""}`} />}
          </span>
          <span className={`text-[16.5px] leading-[1.3] ${s.state === "now" ? "font-semibold" : s.state === "next" ? "text-muted" : ""}`}>
            {s.text}
            <span className="sr-only">{s.state === "done" ? ", done" : s.state === "now" ? ", now" : ", next"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// where each part of the move stands: the money, the visa, the journey, the new city
function Tiles({ tiles }: { tiles: R[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.key}>
          <Link href={t.href ?? "/move"} className="group flex h-full min-h-[168px] flex-col rounded-[26px] bg-soft p-4 transition-colors hover:bg-soft-line/60 md:min-h-[190px] md:p-5">
            <span className="text-[15px] text-muted">{t.detail}</span>
            <span className="mt-0.5 block text-[17px] font-semibold leading-[1.25] underline-offset-4 group-hover:underline md:text-[19px]">{t.title}</span>
            <span className="mt-auto flex items-end justify-between gap-2 pt-3">
              {t.side?.pill ? <span className={`whitespace-nowrap rounded-full px-[11px] py-1 text-[14px] font-semibold ${PILL[t.side.pill.tone]}`}>{t.side.pill.text}</span> : <span />}
              {t.picture && "thing" in t.picture && <img src={thingOf(t.picture.thing)} alt="" loading="lazy" decoding="async" className="-mb-1 -mr-1 h-11 w-auto min-w-0 max-w-[56px] object-contain md:h-[84px] md:max-w-[120px]" />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const Title = ({ part }: { part: P }) => (
  <h2 id={`${part.id}-h`} className="text-[20px] font-[650] tracking-[-0.012em]">
    {part.title}
    {part.count ? <span className="ml-1.5 font-medium text-muted tabular">{part.count}</span> : null}
  </h2>
);
const More = ({ part }: { part: P }) =>
  part.more ? (
    <Link href={part.more.href} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end text-[15px] font-semibold hover:underline" aria-label={`${part.more.label}: ${part.title.toLowerCase()}`}>
      {part.more.label}
    </Link>
  ) : null;
const Head = ({ part }: { part: P }) => (
  <div className="flex min-h-11 items-center justify-between gap-3">
    <Title part={part} />
    <More part={part} />
  </div>
);

// a list of one has the room to be a poster
function One({ row }: { row: R }) {
  const p = row.picture, crest = !!p && "crest" in p;
  const picture = !p || "day" in p ? null : "crest" in p ? crestOf(p.crest) : thingOf(p.thing);
  return (
    <Link href={row.href ?? "#"} className="group relative mt-1 flex min-h-[116px] flex-1 flex-col justify-between gap-3 pr-[118px] md:pr-0">
      <span className="block">
        <span className="block font-serif text-[27px] leading-[1.08] tracking-[-0.01em] underline-offset-4 group-hover:underline [overflow-wrap:anywhere]">{row.title}</span>
        {row.detail && <span className="mt-1.5 block text-[16px] leading-snug text-muted">{row.detail}</span>}
      </span>
      <span className="flex items-end justify-between gap-3 md:min-h-[96px]">
        <span className="block pb-1 md:self-end">
          {row.side?.top && <span className="block text-[18px] font-semibold tabular">{row.side.top}</span>}
          {row.side?.under && <span className={`block text-[15px] ${row.side.hot ? "font-semibold text-signal" : "text-muted"}`}>{row.side.under}</span>}
        </span>
        {picture && <img src={picture} alt="" loading="lazy" decoding="async" className={`absolute right-0 top-0 md:bottom-0 md:top-auto ${crest ? "size-[96px] rounded-[22px]" : "h-[112px] w-auto object-contain"}`} />}
      </span>
    </Link>
  );
}

// the schools, side by side. one or two (offers, mostly) share the whole width and show the wide picture
function Schools({ part }: { part: P }) {
  const cards = part.cards ?? [], few = cards.length < 3;
  const cols = cards.length === 1 ? "auto-cols-[100%]" : few ? "auto-cols-[min(78%,300px)] md:auto-cols-[calc((100%-16px)/2)]" : cards.length === 3 ? "auto-cols-[min(78%,300px)] md:auto-cols-[calc((100%-32px)/3)]" : "auto-cols-[min(78%,300px)] md:auto-cols-[calc((100%-32px)/3)] lg:auto-cols-[calc((100%-48px)/4)]";
  return (
    <section aria-labelledby={`${part.id}-h`} className="min-w-0 scroll-mt-24">
      <Shelf title={<Title part={part} />} more={<More part={part} />} cols={cols} count={cards.length}>
        {cards.map((c) => (
          <li key={c.key} className="snap-start">
            {few ? (
              <>
                <span className="block h-full lg:hidden">
                  <SchoolCard card={c} />
                </span>
                <span className="hidden h-full lg:block">
                  <SchoolCard card={c} wide />
                </span>
              </>
            ) : (
              <SchoolCard card={c} />
            )}
          </li>
        ))}
      </Shelf>
    </section>
  );
}

// the agents' house after dark: what they have in hand, or what they did today
function Night({ part, className }: { part: P; className: string }) {
  return (
    <section aria-labelledby={`${part.id}-h`} className={`relative isolate flex min-h-[316px] flex-col overflow-hidden rounded-[26px] bg-[#02093b] px-5 pb-1 pt-3 text-white ${className}`}>
      <img src={NIGHT} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute -bottom-[62px] -right-5 -z-10 h-auto w-[330px] max-w-none select-none [mask-image:linear-gradient(90deg,transparent,rgb(0_0_0/0.2)_12%,#000_34%)]" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(#02093b_12%,transparent_52%,transparent_80%,rgb(2_9_59/0.82)_94%)]" />
      <h2 id={`${part.id}-h`} className="flex min-h-11 items-center text-[20px] font-[650] tracking-[-0.012em]">
        {part.title}
      </h2>
      {part.note && <p className="text-[15px] leading-snug text-white/85">{part.note}</p>}
      {part.rows && part.rows.length > 0 && (
        <ul className="mt-0.5 space-y-2">
          {part.rows.map((r) => (
            <li key={r.key} className="flex gap-3">
              <span aria-hidden className="mt-[7px] size-2 shrink-0 rounded-full bg-[#ffc968]" />
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold leading-[1.25]">{r.title}</span>
                {r.detail && <span className="line-clamp-1 text-[14.5px] text-white/80">{r.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {part.foot && (
        <Link href={part.foot.href} className="mt-auto flex min-h-[50px] items-center justify-between gap-3 pt-[88px] text-[15px] font-semibold hover:underline">
          {part.foot.label}
          <ChevronRight className="size-[18px]" aria-hidden />
        </Link>
      )}
    </section>
  );
}

// one part of the page, a list. on a phone it lies straight on the page, on a computer it's a card with a thin line
// round it
export function Part({ part, className = "" }: { part: P; className?: string }) {
  if (part.cards) return <div className={className}><Schools part={part} /></div>;
  if (part.night) return <Night part={part} className={className} />;
  if (part.tiles)
    return (
      <section aria-labelledby={`${part.id}-h`} className={className}>
        <Head part={part} />
        <div className="pt-1.5">
          <Tiles tiles={part.tiles} />
        </div>
      </section>
    );
  return (
    <section
      id={part.id === "needs-you" ? "needs-you" : undefined}
      aria-labelledby={`${part.id}-h`}
      className={`flex min-w-0 scroll-mt-24 flex-col md:rounded-[26px] md:px-5 md:pt-3 md:shadow-[inset_0_0_0_1.5px_var(--line)] ${part.foot ? "md:pb-1" : "md:pb-3"} ${className}`}
    >
      <Head part={part} />
      {part.note && <p className="mb-1.5 text-[15px] leading-snug text-muted">{part.note}</p>}
      {part.steps && <Steps steps={part.steps} />}
      {part.rows?.length === 1 && part.poster ? <One row={part.rows[0]} /> : part.rows && part.rows.length > 0 ? <Rows rows={part.rows} shown={part.shown ?? part.rows.length} brief={part.brief} /> : null}
      {part.foot && (
        <Link href={part.foot.href} className="mt-auto flex min-h-[50px] items-center justify-between gap-3 border-t border-line text-[15px] font-semibold hover:underline">
          {part.foot.label}
          <span className="inline-flex items-center gap-1.5 font-normal text-muted">
            {part.foot.note}
            <ChevronRight className="size-[18px]" aria-hidden />
          </span>
        </Link>
      )}
    </section>
  );
}

// where they are between their profile and their first day. a phone shows the stretch of road they're on and five
// steps, a computer all ten stops. both open the whole road (app/(app)/journey)
export function Road({ stage }: { stage: StageId | null }) {
  const r = roadAt(stage);
  const dots = (names: readonly string[], at: number, wide: boolean) => (
    <ol className={`grid ${wide ? "min-w-[720px] grid-cols-10" : "mt-3.5 grid-cols-5"}`}>
      {names.map((n, k) => {
        const done = k < at, now = k === at;
        return (
          <li key={n} aria-current={now ? "step" : undefined} className={`relative flex flex-col items-center gap-[7px] text-center leading-[1.2] ${wide ? "text-[14px]" : "text-[13px]"} ${now ? "font-[650] text-foreground" : done ? "text-foreground" : "text-muted"}`}>
            {k < names.length - 1 && <span aria-hidden className={`absolute left-[calc(50%+11px)] right-[calc(-50%+11px)] top-1.5 h-0.5 rounded-full ${done ? "bg-foreground" : "bg-soft-line"}`} />}
            <span aria-hidden className={`rounded-full ${now ? "size-3.5 bg-brand shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_16%,transparent)]" : done ? "m-0.5 size-2.5 bg-foreground" : "m-0.5 size-2.5 border-2 border-muted/50 bg-surface"}`} />
            {n}
          </li>
        );
      })}
    </ol>
  );
  return (
    <section id="journey" aria-labelledby="journey-h" className="scroll-mt-24 overflow-hidden md:rounded-[26px] md:bg-soft md:px-5 md:pb-[22px] md:pt-3.5 xl:relative xl:pl-[332px]">
      <img src={r.picture} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute inset-y-0 left-0 hidden h-full w-[308px] object-cover xl:block" />
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-5 px-1 md:min-h-9 md:px-0">
        <h2 id="journey-h" className="text-[21px] font-[650] tracking-[-0.012em] md:text-[19px]">
          Your road to the first day
        </h2>
        <p className="hidden items-center gap-4 text-[15px] text-muted md:flex">
          {r.at}
          {r.next ? `. Next, ${r.next}.` : "."}
          <Link href="/journey" className="inline-flex min-h-11 items-center gap-1 font-semibold text-foreground hover:underline">
            See every step
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </p>
      </div>
      <div className="md:hidden">
        <Link href="/journey" className="relative mt-1 block h-[132px] overflow-hidden rounded-3xl bg-[#2a2966]">
          <img src={r.picture} alt="" loading="lazy" className="size-full object-cover" />
          <span className={`absolute bottom-3 inline-flex min-h-10 items-center rounded-full bg-white px-4 text-[15px] font-semibold text-[#14111c] ${r.side === "left" ? "left-3" : "right-3"}`}>{r.at}</span>
        </Link>
        {dots(STEPS, r.step, false)}
      </div>
      <div className="-mx-2 mt-4 hidden overflow-x-auto px-2 pb-1 [scrollbar-width:none] md:block">{dots(STOPS.map((s) => s.label), r.stop, true)}</div>
    </section>
  );
}
