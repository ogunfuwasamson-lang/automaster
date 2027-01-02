import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { Look } from "@/lib/app/looks";
import { crestOf, thingOf, type Thing } from "@/lib/look-art";

// lists on soft grey, as the phone apps draw them: what it is, one line about it, and where it leads. a second button or
// a chip on one is white (--quiet)

export const softClass = "rounded-[26px] bg-soft [--quiet:var(--surface)]";

export function SoftList({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul aria-label={label} className={`${softClass} px-4 md:px-5 [&>li:first-child_.line]:border-t-0 ${className}`}>
      {children}
    </ul>
  );
}

// href: the whole row leads there. children: what opens under it, or its buttons
export function SoftRow({ picture, title, detail, side, href, external = false, children, id, current = false }: { picture?: ReactNode; title: ReactNode; detail?: ReactNode; side?: ReactNode; href?: string; external?: boolean; children?: ReactNode; id?: string; current?: boolean }) {
  const words = (
    <span className="flex items-stretch gap-3.5">
      {picture ? <span className="flex shrink-0 items-center">{picture}</span> : null}
      <span className="line flex min-h-[68px] min-w-0 flex-1 items-center gap-3 border-t border-soft-line py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-semibold leading-[1.25] decoration-1 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{title}</span>
          {detail ? <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{detail}</span> : null}
        </span>
        {side ? <span className="flex shrink-0 items-center gap-2 text-right">{side}</span> : null}
        {href ? <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden /> : null}
      </span>
    </span>
  );
  return (
    <li id={id} aria-current={current ? "step" : undefined} className="scroll-mt-24">
      {!href ? (
        words
      ) : external ? (
        <a href={href} target="_blank" rel="noreferrer" className="group block">
          {words}
        </a>
      ) : href.startsWith("/api/") ? (
        <a href={href} className="group block">
          {words}
        </a>
      ) : (
        <Link href={href} className="group block">
          {words}
        </Link>
      )}
      {children}
    </li>
  );
}

// ---- what stands at the start of a row ----

export const Crest = ({ look, size = 46 }: { look: Look; size?: number }) => <img src={crestOf(look)} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ width: size, height: size }} className="shrink-0 rounded-[28%]" />;

export function ThingPic({ thing, size = 46 }: { thing: Thing; size?: number }) {
  return (
    <span aria-hidden className="grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <img src={thingOf(thing)} alt="" loading="lazy" decoding="async" style={{ maxWidth: size - 4, maxHeight: size - 4 }} className="object-contain" />
    </span>
  );
}

// a small white drawing on a square of its own colour: settings
const COLOURS = { ink: "#3d3a52", gold: "#8a5a00", red: "#a52a12", purple: "#4a169a", orange: "#b3390a", green: "#0b6b43", wine: "#8a2444", teal: "#006270", blue: "#0534a8", navy: "#1c2a6b" };
export type Colour = keyof typeof COLOURS;
export const Glyph = ({ icon: Icon, colour = "ink" }: { icon: LucideIcon; colour?: Colour }) => (
  <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-[11px] text-white" style={{ background: COLOURS[colour] }}>
    <Icon className="size-[20px]" strokeWidth={1.9} />
  </span>
);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DayTile = ({ day }: { day: string }) => (
  <span aria-hidden className="grid h-[52px] w-[46px] shrink-0 place-content-center rounded-[13px] bg-[var(--quiet)] text-center">
    <span className="text-[12px] leading-[1.1] text-muted">{MON[Number(day.slice(5, 7)) - 1]}</span>
    <span className="text-[19px] font-bold leading-[1.1] tabular">{Number(day.slice(8, 10))}</span>
  </span>
);

// ---- something they can do, as a row ----

export const actionRow = "group flex min-h-[60px] w-full items-center gap-3.5 text-left text-[16px] font-semibold transition-opacity disabled:opacity-50";
export const ActionIcon = ({ icon: Icon, spin = false }: { icon: LucideIcon; spin?: boolean }) => (
  <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[var(--quiet)]">
    <Icon className={`size-[19px] ${spin ? "animate-spin" : ""}`} strokeWidth={1.9} />
  </span>
);
export const actionWords = "min-w-0 flex-1 leading-[1.25] decoration-1 underline-offset-4 group-hover:underline";
