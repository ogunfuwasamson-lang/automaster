import Link from "next/link";
import type { Match } from "@/lib/app/explore";
import { ART, pictureOf } from "@/lib/look-art";
import { shortDay } from "@/lib/home-screen";
import { ChancePill, keep } from "./chance";

// a programme they haven't started, as the phone apps draw it: the school's landmark with how likely it is, and under it
// the name, the date, what it costs, and the reason
const money = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;

export function ProgrammeCard({ m }: { m: Match }) {
  const art = ART[m.school.look], p = pictureOf({ look: m.school.look });
  const d = m.deadline, past = d.days !== null && d.days < 0, soon = d.days !== null && d.days >= 0 && d.days <= 14;
  return (
    <Link href={`/shortlist/${m.id}`} className="group block">
      <span style={{ background: art.sky }} className="relative block h-[196px] overflow-hidden rounded-[26px] md:h-[210px]">
        <img src={p.tall} alt="" loading="lazy" decoding="async" className="absolute inset-x-0 bottom-0 h-auto w-full select-none transition-transform duration-500 group-hover:scale-[1.03]" />
        {m.chance.band && <ChancePill chance={m.chance} className="absolute left-3 top-3" />}
      </span>
      <span className="mt-3 flex items-start justify-between gap-4 px-1">
        <span className="min-w-0">
          <span className="block font-serif text-[23px] leading-[1.08] decoration-1 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{m.school.short}</span>
          <span className="mt-1 line-clamp-2 text-[15.5px] leading-[1.35] text-muted">{[m.programme, m.school.country].filter(Boolean).join(", ")}</span>
        </span>
        <span className="shrink-0 whitespace-nowrap pt-0.5 text-right">
          <span className={`block text-[16px] font-semibold tabular ${past ? "text-muted line-through" : soon ? "text-signal" : ""}`}>{d.date ? shortDay(d.date) : d.note}</span>
          {m.tuition ? <span className="block text-[15px] text-muted tabular">{`${money(m.tuition.usd)}${m.tuition.per === "year" ? " a year" : ""}`}</span> : null}
        </span>
      </span>
      {/* without their grades every card would say the same thing: the page asks for them once, above the list */}
      {m.chance.band && <span className="mt-1.5 block px-1 text-[15px] leading-[1.4]">{keep(m.chance.line)}</span>}
    </Link>
  );
}
