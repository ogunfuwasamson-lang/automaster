import { thingOf } from "@/lib/look-art";
import type { MoveStatus } from "@/lib/move-plan";

type Place = { city: string; code: string | null };
const DOT: Record<MoveStatus["tone"], string> = { ok: "bg-go", soon: "bg-signal", late: "bg-stop", choose: "bg-brand" };

// the trip as a boarding pass: from, to, the dates that matter, and one sentence on how the move stands. airport codes
// only once both are known: never one made up from the city's name
export function Ticket({ from, to, dates, status }: { from: Place; to: Place; dates: { label: string; value: string }[]; status: MoveStatus }) {
  const codes = !!from.code && !!to.code;
  const end = (p: Place, right = false) => (
    <span className={`block min-w-0 ${right ? "text-right" : ""}`}>
      <span className={`block ${codes ? "text-[38px] font-[750] leading-none tracking-[-0.045em] lg:text-[46px]" : "font-serif text-[25px] leading-[1.05] lg:text-[30px]"}`}>{codes ? p.code : p.city}</span>
      {codes && <span className="mt-1.5 block truncate text-[15.5px] text-muted">{p.city}</span>}
    </span>
  );
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <span className="sr-only">
          From {from.city} to {to.city}
        </span>
        {end(from)}
        <span aria-hidden className="relative mt-[18px] h-0 min-w-[76px] flex-1 border-t-2 border-dotted border-muted/45 lg:mt-[22px]">
          <img src={thingOf("plane")} alt="" className="absolute left-1/2 top-0 h-[38px] w-auto max-w-none -translate-x-1/2 -translate-y-1/2 lg:h-[46px]" />
        </span>
        {end(to, true)}
      </div>
      {dates.length > 0 && (
        <dl className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t-[1.5px] border-dashed border-line pt-4 ${dates.length > 3 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          {dates.map((d) => (
            <div key={d.label}>
              <dt className="text-[15px] leading-tight text-muted">{d.label}</dt>
              <dd className="mt-1 text-[17px] font-[650] leading-tight">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-4 flex gap-2.5 text-[16px] leading-[1.35]">
        <span aria-hidden className={`mt-[7px] size-2 shrink-0 rounded-full ${DOT[status.tone]}`} />
        {status.text}
      </p>
    </div>
  );
}
