import Link from "next/link";
import { ART, pictureOf } from "@/lib/look-art";
import { CARD_STEPS, type Card } from "@/lib/home-screen";

// a school as a card in its own colours, as the phone apps draw it: the name in the sky, the landmark under it, and on
// white the one thing to know. an application also shows how far it has got
export function SchoolCard({ card: c, wide = false }: { card: Card; wide?: boolean }) {
  const art = ART[c.school.look], p = pictureOf({ look: c.school.look });
  const name = c.school.short;
  return (
    <Link
      href={c.href}
      style={{ ["--sky" as string]: art.sky }}
      className={`group relative isolate flex h-full flex-col overflow-hidden rounded-[26px] bg-[var(--sky)] p-2.5 transition-transform duration-200 hover:-translate-y-0.5 ${wide ? "min-h-[330px]" : "min-h-[336px]"} ${art.light ? "text-[#14111c]" : "text-white"}`}
    >
      {/* the words keep a little of their own sky behind them */}
      <span aria-hidden className={`absolute inset-x-0 top-0 -z-10 h-[170px] ${wide ? "hidden" : ""} bg-[linear-gradient(var(--sky)_38%,color-mix(in_srgb,var(--sky)_70%,transparent)_66%,transparent)]`} />

      <span className="flex min-h-8 items-center justify-between gap-2 px-1.5">
        {c.badge ? (
          <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-[13.5px] font-semibold ${c.badge.you ? "bg-white text-[#b3390a]" : art.light ? "bg-white/45" : "bg-white/20"}`}>{c.badge.text}</span>
        ) : (
          <span />
        )}
        {c.corner && <span className={`whitespace-nowrap text-[14.5px] font-semibold tabular ${c.corner.hot || wide ? "rounded-full bg-[#14111c]/70 px-2.5 py-0.5 text-white" : ""}`}>{c.corner.text}</span>}
      </span>
      <span className="mt-2 block px-1.5">
        <span className={`line-clamp-2 font-serif leading-[1.04] tracking-[-0.01em] [overflow-wrap:anywhere] ${name.length > 24 ? "text-[23px]" : "text-[27px]"}`}>{name}</span>
        {c.programme && <span className="mt-1 line-clamp-2 text-[14.5px] leading-[1.3] opacity-90">{c.programme}</span>}
      </span>

      <span className="relative mt-auto block pt-10">
        {/* the landmark stands on the white panel, however tall that is */}
        <img
          src={wide ? p.wide : p.tall}
          alt=""
          loading="lazy"
          decoding="async"
          className={`pointer-events-none absolute -z-20 max-w-none select-none ${wide ? "-right-2.5 bottom-[calc(100%-66px)] h-[252px] w-auto [mask-image:linear-gradient(90deg,transparent,rgb(0_0_0/0.12)_12%,rgb(0_0_0/0.6)_30%,#000_48%),linear-gradient(to_top,transparent,#000_26px)] [mask-composite:intersect]" : "-left-2.5 bottom-[calc(100%-66px)] h-auto w-[calc(100%+20px)] [mask-image:linear-gradient(to_top,transparent,#000_26px)]"}`}
        />
        <span className="block rounded-[18px] bg-white px-3.5 py-3 text-[#14111c] dark:bg-[#1c1c20] dark:text-[#f4f4f5]">
        <span className="line-clamp-2 text-[15.5px] font-semibold leading-[1.28] underline-offset-4 group-hover:underline">{c.now}</span>
        {c.note && <span className="mt-0.5 block truncate text-[14px] text-[#5e5b6b] dark:text-[#a5a3b0]">{c.note}</span>}
        {c.steps && <Steps at={c.steps.at} part={c.steps.part} />}
        </span>
      </span>
    </Link>
  );
}

export function Steps({ at, part, className = "mt-2.5" }: { at: number; part: number; className?: string }) {
  return (
    <span className={`block ${className}`} role="img" aria-label={`Step ${at + 1} of ${CARD_STEPS.length}: ${CARD_STEPS[at].toLowerCase()}`}>
      <span aria-hidden className="grid grid-cols-5 gap-1">
        {CARD_STEPS.map((n, k) => (
          <span key={n}>
            <span className="block h-[5px] overflow-hidden rounded-full bg-[#dddbe5] dark:bg-[#3a3a42]">
              <span className="block h-full rounded-full bg-[#14111c] dark:bg-white" style={{ width: k < at ? "100%" : k === at ? `${Math.max(14, Math.round(part * 100))}%` : 0 }} />
            </span>
            <span className={`mt-1 block text-center text-[12px] leading-none ${k === at ? "font-semibold" : "text-[#5e5b6b] dark:text-[#a5a3b0]"}`}>{n}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
