"use client";
import { useState } from "react";
import { ArrowRight, Award, GraduationCap, Search } from "lucide-react";

// the hero's search: programmes go to the matcher (/match reads `goal` and shows programmes before any sign-up),
// scholarships to the finder (?citizenship=, the visitor's own country picked to start)
export function HeroSearch({ countries, defaultCountry }: { countries: string[]; defaultCountry: string }) {
  const [mode, setMode] = useState<"programmes" | "scholarships">("programmes");
  const programmes = mode === "programmes";
  const tab = (on: boolean) =>
    `inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors sm:h-10 sm:flex-none sm:px-[18px] sm:text-[14.5px] ${
      on ? "bg-ink text-on-ink" : "text-muted hover:text-foreground"
    }`;
  return (
    <div className="mt-7 w-full sm:mx-auto sm:mt-9 sm:max-w-[620px]">
      <div role="group" aria-label="What to look for" className="mb-2.5 flex gap-1 rounded-full border border-line bg-surface/90 p-1 sm:mb-3.5 sm:inline-flex">
        <button type="button" aria-pressed={programmes} onClick={() => setMode("programmes")} className={tab(programmes)}>
          <GraduationCap className="size-[17px]" aria-hidden /> Programmes
        </button>
        <button type="button" aria-pressed={!programmes} onClick={() => setMode("scholarships")} className={tab(!programmes)}>
          <Award className="size-[17px]" aria-hidden /> Scholarships
        </button>
      </div>
      <form action={programmes ? "/match" : "/tools/scholarship-finder"} className="text-left">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:rounded-full sm:border sm:border-line sm:bg-surface sm:p-[7px] sm:pl-[22px] sm:shadow-[0_1px_2px_rgb(9_9_11/0.04),0_18px_40px_-22px_rgb(9_9_11/0.28)] sm:focus-within:border-neutral-400">
          <div className="flex h-14 items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 shadow-[0_1px_2px_rgb(9_9_11/0.04),0_14px_30px_-20px_rgb(9_9_11/0.3)] focus-within:border-neutral-400 sm:h-auto sm:flex-1 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            <Search className="size-5 shrink-0 text-muted" aria-hidden />
            {programmes ? (
              <>
                <label htmlFor="hero-goal" className="sr-only">
                  What do you want to study?
                </label>
                <input
                  id="hero-goal"
                  name="goal"
                  placeholder="What do you want to study?"
                  className="h-12 min-w-0 flex-1 bg-transparent text-[16.5px] outline-none placeholder:text-neutral-400 sm:text-[17px]"
                />
              </>
            ) : (
              <>
                <label htmlFor="hero-citizenship" className="shrink-0 text-[16px] text-muted">
                  Citizen of
                </label>
                <select
                  id="hero-citizenship"
                  name="citizenship"
                  defaultValue={defaultCountry}
                  className="h-12 min-w-0 flex-1 cursor-pointer bg-transparent text-[16.5px] font-medium outline-none sm:text-[17px]"
                >
                  {countries.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </>
            )}
          </div>
          <button className="inline-flex h-[54px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-ink px-6 text-[16.5px] font-semibold text-on-ink transition-opacity hover:opacity-90 sm:h-[50px] sm:rounded-full sm:px-[26px] sm:text-[16px]">
            {programmes ? "See my matches" : "Find scholarships"} <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      </form>
    </div>
  );
}
