import Link from "next/link";
import { bigOf } from "@/lib/look-art";
import { shortDay } from "@/lib/home-screen";
import { awardFit } from "@/lib/fit-words";

export type Award = { id: string; name: string; sponsor: string | null; amount: string | null; deadline: string | null; days: number | null; fit: string | null; status: string | null; label: string; won: number | null };

// a scholarship, in gold
export function AwardCard({ a }: { a: Award }) {
  const aside = a.status === "not_for_me", past = a.days !== null && a.days < 0;
  const tag = a.status === "awarded" ? (a.won ? `You won $${a.won.toLocaleString("en-US")}` : "You won it") : a.status ? a.label : a.fit ? awardFit[a.fit] : null;
  return (
    <Link href={`/shortlist/awards/${a.id}`} className={`group relative flex h-full min-h-[218px] flex-col overflow-hidden rounded-[26px] p-5 text-[#14111c] transition-transform duration-200 hover:-translate-y-0.5 ${aside ? "bg-[#ece9e2]" : "bg-[#ffd483]"}`}>
      <img src={bigOf("medal")} alt="" loading="lazy" decoding="async" className={`absolute -right-2 top-4 h-[128px] w-auto ${aside ? "opacity-40 grayscale" : ""}`} />
      {tag && <span className="mb-3 inline-flex min-h-7 items-center self-start rounded-full bg-white/70 px-2.5 text-[14px] font-semibold">{tag}</span>}
      <span className="block max-w-[74%]">
        <span className="line-clamp-3 font-serif text-[23px] leading-[1.1] decoration-1 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{a.name}</span>
        {a.sponsor && !a.name.includes(a.sponsor) && <span className="mt-1 line-clamp-1 text-[15px]">{a.sponsor}</span>}
      </span>
      <span className="mt-auto flex items-end justify-between gap-4 pt-5">
        <span className="line-clamp-2 min-w-0 text-[16px] font-semibold leading-[1.3]">{a.amount}</span>
        <span className="shrink-0 whitespace-nowrap text-right">
          {a.deadline ? (
            <>
              <span className={`block text-[16px] font-semibold tabular ${past ? "opacity-60" : ""}`}>{shortDay(a.deadline)}</span>
              <span className={`block text-[15px] tabular ${!past && a.days! <= 14 ? "font-semibold text-[#9c2f05]" : ""}`}>{past ? "Passed" : a.days === 0 ? "Today" : a.days === 1 ? "1 day" : `${a.days} days`}</span>
            </>
          ) : (
            <span className="block text-[15px]">No date yet</span>
          )}
        </span>
      </span>
    </Link>
  );
}
