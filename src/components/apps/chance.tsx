import type { ReactNode } from "react";
import Link from "next/link";
import { Check, CircleHelp, Minus, PencilLine, Plus, X, type LucideIcon } from "lucide-react";
import { BAND, type Band, type Chance, type Counts, type Part, type State } from "@/lib/chance-words";
import { SoftList, SoftRow } from "@/components/ui/soft";

// how realistic a programme is: a word and a reason, never a number (lib/chance)
// "IELTS 7" stays on one line
export const keep = (s: string) => s.replace(/\b(IELTS|TOEFL|GPA of|about|is|in) (?=[$\d])/g, "$1\u00a0");
const DOT: Record<Band, string> = { likely: "bg-[#0b7a4b]", possible: "bg-[#d9730d]", ambitious: "bg-[#14111c]" };

// on a picture, where the page's own colours don't reach
export function ChancePill({ chance, className = "" }: { chance: Chance; className?: string }) {
  return (
    <span className={`inline-flex min-h-8 items-center gap-2 rounded-full bg-white px-3 text-[14.5px] font-[650] text-[#14111c] ${className}`}>
      {chance.band && <span aria-hidden className={`size-2 rounded-full ${DOT[chance.band]}`} />}
      {chance.band ? BAND[chance.band].word : "Add your grades"}
    </span>
  );
}

// three steps, as high as it's likely, in the page's own colour
export function ChanceMark({ band, size = 72 }: { band: Band | null; size?: number }) {
  const up = band === "likely" ? 3 : band === "possible" ? 2 : band === "ambitious" ? 1 : 0;
  return (
    <svg aria-hidden viewBox="0 0 72 72" width={size} height={size} className="shrink-0">
      {[0, 1, 2].map((n) => (
        <rect key={n} x={6 + n * 21} y={46 - n * 17} width="17" height={20 + n * 17} rx="6" fill="var(--ring, var(--foreground))" fillOpacity={n < up ? 1 : 0.16} />
      ))}
    </svg>
  );
}

const STATE: Record<State, { icon: LucideIcon; look: string; says: string }> = {
  met: { icon: Check, look: "bg-go/14 text-go", says: "You have this" },
  near: { icon: Minus, look: "bg-signal/14 text-signal", says: "Could go either way" },
  short: { icon: X, look: "bg-stop/12 text-stop", says: "Below what they ask" },
  todo: { icon: Plus, look: "bg-signal/14 text-signal", says: "Still to get" },
  tell: { icon: PencilLine, look: "bg-[var(--quiet)] text-foreground", says: "Tell us" },
  open: { icon: CircleHelp, look: "bg-[var(--quiet)] text-muted", says: "Not found yet" },
};

// grades, English, tests and money: what they ask for, and where the student stands. notes: what the school's page says, in
// its own detail
export function ChanceParts({ parts, notes = {} }: { parts: Part[]; notes?: Partial<Record<Part["topic"], string | null>> }) {
  return (
    <SoftList>
      {parts.map((x) => {
        const s = STATE[x.state], note = notes[x.topic] === x.title ? null : notes[x.topic];
        const detail: ReactNode = (
          <>
            {x.detail && keep(x.detail)}
            {note && note !== x.detail && <span className={`block ${x.detail ? "mt-1" : ""}`}>{note}</span>}
          </>
        );
        return (
          <SoftRow
            key={x.topic}
            picture={
              <span className={`grid size-[38px] place-items-center rounded-full ${s.look}`}>
                <s.icon className="size-[19px]" strokeWidth={2.4} aria-hidden />
                <span className="sr-only">{s.says}</span>
              </span>
            }
            title={keep(x.title)}
            detail={x.detail || note ? detail : null}
          />
        );
      })}
    </SoftList>
  );
}

// the whole list at a glance: how many are likely, possible and ambitious. each one shows only its own, and again shows all
export function Balance({ counts, on, href }: { counts: Counts; on: Band | null; href: (band: Band | null) => string }) {
  return (
    <nav aria-label="How likely they are" className="grid grid-cols-3 gap-1 rounded-[26px] bg-soft p-1.5 md:gap-1.5 md:p-2">
      {(["likely", "possible", "ambitious"] as const).map((b) => {
        const n = counts[b], open = on === b;
        const body = (
          <>
            <ChanceMark band={b} size={38} />
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-[16px] font-[650] leading-[1.2] md:text-[19px]">
                <span className="tabular">{n}</span> {BAND[b].word.toLowerCase()}
              </span>
              <span className="mt-0.5 hidden text-[15px] leading-[1.35] text-muted lg:block">{BAND[b].means}</span>
            </span>
          </>
        );
        const look = `flex min-h-[72px] items-center gap-2.5 rounded-[20px] px-3 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-2 md:gap-4 md:px-5 md:py-4 ${open ? "bg-surface" : ""}`;
        return n ? (
          <Link key={b} href={href(open ? null : b)} scroll={false} aria-current={open ? "true" : undefined} className={`${look} transition-colors hover:bg-surface`}>
            {body}
          </Link>
        ) : (
          <div key={b} className={`${look} opacity-55`}>
            {body}
          </div>
        );
      })}
    </nav>
  );
}
