import { crestOf, thingOf } from "@/lib/look-art";
import type { Picture as P } from "@/lib/home-screen";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// what stands beside a row: the school's landmark, a small object, or a day off a calendar. said by the words next to
// it, so it's hidden from a screen reader
export function Picture({ picture }: { picture: P }) {
  if (!picture) return null;
  if ("crest" in picture) return <img src={crestOf(picture.crest)} alt="" width={46} height={46} loading="lazy" decoding="async" className="size-[46px] shrink-0 self-center rounded-[13px]" />;
  if ("thing" in picture)
    return (
      <span aria-hidden className="grid size-[46px] shrink-0 place-items-center self-center">
        <img src={thingOf(picture.thing)} alt="" loading="lazy" decoding="async" className="max-h-10 max-w-10 object-contain" />
      </span>
    );
  return (
    <span aria-hidden className="grid h-[50px] w-[46px] shrink-0 place-content-center self-center rounded-[13px] bg-soft text-center">
      <span className="text-[12px] leading-[1.1] text-muted">{MON[Number(picture.day.slice(5, 7)) - 1]}</span>
      <span className="text-[19px] font-bold leading-[1.1] tabular">{Number(picture.day.slice(8, 10))}</span>
    </span>
  );
}
