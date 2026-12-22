import type { ReactNode } from "react";
import type { MoveStatus } from "@/lib/move-plan";

// the top of the move (redesign, 4 dec 2026): where they're going as a boarding pass, the days left on a departure
// board, the four dates that matter, and one sentence on how it stands. dark in both themes, like a real pass

type Place = { city: string; code: string | null };

const DOT: Record<MoveStatus["tone"], string> = { ok: "bg-emerald-400", soon: "bg-orange-400", late: "bg-red-400", choose: "bg-[#f0a3bd]" };

function Plane({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 24" fill="none" className={className} aria-hidden>
      <path d="M2 12h34" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 4" />
      <path d="M48.5 17.5 47 11l2.9-2.9c1.2-1.2 1.6-2.9 1.2-3.7-.8-.4-2.5 0-3.7 1.2L44.5 8.5 37.7 7c-.4-.1-.7.1-.9.4l-.2.4c-.2.4-.1.8.2 1.1L42 12l-1.7 2.5h-2.5l-.8.8 2.5 1.7 1.7 2.5.8-.8v-2.5l2.5-1.7 2.9 4.4c.2.3.7.4 1.1.2l.4-.2c.3-.2.5-.6.4-1z" fill="currentColor" />
    </svg>
  );
}

// the days left, one tile per digit, split like a departure board
export function Flaps({ days, size = "lg" }: { days: number; size?: "lg" | "sm" }) {
  const digits = String(Math.max(0, Math.min(999, days))).split("");
  const tile = size === "lg" ? "h-[52px] w-[38px] text-[34px]" : "h-11 w-8 text-[28px]";
  return (
    <span className="flex items-end gap-2.5" role="img" aria-label={`${days} day${days === 1 ? "" : "s"} to go`}>
      <span className="flex gap-1" aria-hidden>
        {digits.map((d, i) => (
          <span key={i} className={`relative grid place-items-center overflow-hidden rounded-md bg-white/[0.07] font-serif leading-none tabular ${tile}`}>
            <span className="absolute inset-x-0 bottom-0 h-1/2 bg-white/[0.04]" />
            <span className="absolute inset-x-0 top-1/2 h-px bg-black/50" />
            <span className="relative">{d}</span>
          </span>
        ))}
      </span>
      <span className="pb-1 text-[14px] text-flap/70" aria-hidden>
        day{days === 1 ? "" : "s"} to go
      </span>
    </span>
  );
}

export function BoardingPass({ from, to, sub, days, dates, status, action }: { from: Place; to: Place; sub: string; days: number | null; dates: { label: string; value: string }[]; status: MoveStatus; action?: ReactNode }) {
  return (
    <section aria-label="Your move at a glance" className="relative overflow-hidden rounded-2xl bg-board text-flap shadow-lift">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 px-5 pt-5 pb-5 sm:px-6 sm:pt-6">
        <div className="min-w-0 space-y-2.5">
          <h1 className="sr-only">
            Your move: {from.city} to {to.city}
          </h1>
          <p className="label-mono !text-flap/60" aria-hidden>
            Your move
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-hidden>
            <span>
              <span className="block font-serif text-[clamp(30px,8vw,42px)] leading-none">{from.city}</span>
              {from.code && <span className="mt-1 block font-mono text-[12px] tracking-wider text-flap/60">{from.code}</span>}
            </span>
            <Plane className="h-6 w-14 shrink-0 text-flap" />
            <span>
              <span className="block font-serif text-[clamp(30px,8vw,42px)] leading-none">{to.city}</span>
              {to.code && <span className="mt-1 block font-mono text-[12px] tracking-wider text-flap/60">{to.code}</span>}
            </span>
          </div>
          <p className="text-[14px] text-flap/75">{sub}</p>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          {days != null && days >= 0 && <Flaps days={days} />}
          {action}
        </div>
      </div>
      {dates.length > 0 && (
        <>
          <div className="relative mx-5 h-0 border-t border-dashed border-white/15 sm:mx-6" aria-hidden>
            <span className="absolute -top-[11px] -left-[31px] size-[22px] rounded-full bg-background sm:-left-[35px]" />
            <span className="absolute -top-[11px] -right-[31px] size-[22px] rounded-full bg-background sm:-right-[35px]" />
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-4 sm:px-6">
            {dates.map((d) => (
              <div key={d.label}>
                <dt className="text-[12px] text-flap/60">{d.label}</dt>
                <dd className="mt-0.5 font-semibold">{d.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <p className="flex items-center gap-2.5 bg-white/[0.05] px-5 py-3 text-[14px] sm:px-6">
        <span className={`size-2 shrink-0 rounded-full ${DOT[status.tone]}`} aria-hidden />
        <span>{status.text}</span>
      </p>
    </section>
  );
}
