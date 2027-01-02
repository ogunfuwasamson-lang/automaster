import Link from "next/link";
import { Check } from "lucide-react";
import type { ChapterState } from "@/lib/profile-chapters";
import { bigOf, type Thing } from "@/lib/look-art";
import { Section } from "@/components/ui/page";
import { Tag } from "@/components/ui/chip";

const PICTURE: Record<string, Thing> = { basics: "idcard", home: "home", plans: "calendar", school: "book", family: "cups", travel: "passport", money: "coins", beyond: "medal", story: "mic", background: "globe", fineprint: "seal" };

// the questions application forms ask, in short chapters: answered once, and the agents fill every form with them
export function ChapterGrid({ states, readiness }: { states: ChapterState[]; readiness: number }) {
  const done = states.filter((s) => s.total && !s.next.length).length;
  return (
    <Section
      title="What forms ask"
      action={
        <span className="text-[15px] text-muted tabular">
          {done} of {states.length} done
        </span>
      }
      description={`Answer once, and your agents fill every form with it. ${readiness}% is ready.`}
    >
      <ol className="grid grid-cols-2 gap-2.5 md:gap-3 xl:grid-cols-3">
        {states.map((s) => {
          const complete = s.total > 0 && !s.next.length, story = s.chapter.style === "story";
          return (
            <li key={s.chapter.id} className="group relative flex min-h-[164px] flex-col overflow-hidden rounded-[24px] bg-soft p-4 md:min-h-[210px] md:rounded-[26px] md:p-5 [--quiet:var(--surface)]">
              <div className="flex items-start justify-between gap-3">
                <img src={bigOf(PICTURE[s.chapter.id] ?? "docs")} alt="" loading="lazy" className="h-[52px] w-auto max-w-[84px] md:h-[64px] md:max-w-[96px] object-contain object-left" />
                {complete ? (
                  <span role="img" aria-label="Done" className="grid size-8 place-items-center rounded-full bg-go text-white dark:text-neutral-950">
                    <Check className="size-[18px]" strokeWidth={2.8} aria-hidden />
                  </span>
                ) : (
                  <Tag>
                    <span className="tabular">{`${s.done} of ${s.total}`}</span>
                  </Tag>
                )}
              </div>
              <h3 className="mt-auto pt-4 text-[17px] md:mt-0 md:text-[18px] font-[650] leading-[1.2] tracking-[-0.01em]">
                {/* the whole card opens it */}
                <Link href={`/profile/chapters/${s.chapter.id}`} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {s.chapter.title}
                </Link>
              </h3>
              <p className="mt-1 text-[15px] leading-[1.35] text-muted max-md:hidden">{s.chapter.blurb}</p>
              {!complete && story && (
                <a href={`/dashboard?chat=open&say=${encodeURIComponent(`Let's do my profile chapter: ${s.chapter.title}`)}`} className="relative mt-3 hidden min-h-10 items-center self-start rounded-full bg-[var(--quiet)] px-4 text-[15px] font-semibold hover:opacity-80 md:inline-flex">
                  Talk it through
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
