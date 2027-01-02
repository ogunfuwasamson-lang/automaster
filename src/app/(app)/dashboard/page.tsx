import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { loadHome } from "@/lib/home-data";
import { homeScreen, type Note } from "@/lib/home-screen";
import { HomeHero, Pass } from "@/components/home/hero";
import { Part, Road } from "@/components/home/parts";
import { FindQuestion, HomeCount } from "@/components/home/act";
import { WeeklyReportDialog, type WeeklyReport } from "@/components/home/weekly-report";
import { NudgeCard } from "@/components/billing/nudge-card";
import { AutoRefresh } from "@/app/(app)/shortlist/controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

type Search = { calendar?: string; dates?: string; decide?: string };

// back from Google after connecting their calendar
const calendarNote = (sp: Search): Note | null =>
  sp.calendar === "connected"
    ? { tone: "go", text: `Google Calendar is connected. Your ${Number(sp.dates) > 0 ? `${Number(sp.dates)} ` : ""}dates are going on it now, with reminders a week, two days and a day before.` }
    : sp.calendar === "declined"
      ? { text: "Nothing was added to your calendar. You can connect it any time in Settings." }
      : sp.calendar === "error" || sp.calendar === "expired"
        ? { tone: "stop", text: "Google Calendar didn't connect. Try again from Settings." }
        : null;

const TONE = { go: "bg-go/12 text-go", stop: "bg-stop/10 text-stop", plain: "bg-soft text-foreground" };

// the signed-in home page. what it says at each stage is lib/home-screen; the facts come from lib/home-data
export default async function Dashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const auth = await requireUser();
  if (!auth) return null;
  const jar = await cookies();
  const snooze = Number(jar.get("iw_nudge_snooze")?.value) || null;
  const { input, nudge, weekly } = await loadHome(auth, { snooze, read: jar.get("iw_report_seen")?.value ?? null, notice: calendarNote(sp) });
  if (input.stage === "setup") redirect("/onboarding");
  const s = homeScreen(input);
  const side = s.parts.find((p) => p.slot === "side") ?? null;
  const wide = s.parts.filter((p) => p.slot === "wide");
  const thirds = s.parts.filter((p) => p.slot === "third");

  // on a computer: the opening with the list beside it, the schools right across, then up to three in a row, the same
  // height. on a phone the same things follow each other
  return (
    <div className="md:-mt-6 lg:grid lg:grid-cols-6 lg:gap-x-5 lg:gap-y-8">
      <HomeCount n={s.count} />
      <FindQuestion id={sp.decide ?? null} />
      {s.finding && <AutoRefresh every={30_000} />}
      {weekly && (
        <Suspense>
          <WeeklyReportDialog id={weekly.id as string} r={weekly.content as WeeklyReport} />
        </Suspense>
      )}

      <HomeHero hero={s.hero} className={side ? "lg:col-span-4" : "lg:col-span-full"} />

      <div className={`relative -mt-7 flex flex-col gap-8 rounded-t-[28px] bg-background px-4 pb-4 md:mt-6 md:grid md:grid-cols-2 md:gap-x-5 md:gap-y-8 md:rounded-none md:bg-transparent md:p-0 lg:contents ${s.hero.pass ? "pt-0" : "pt-5"}`}>
        {s.hero.pass && <Pass pass={s.hero.pass} className="-mt-[108px] md:hidden" />}

        {s.notes.length > 0 && (
          <ul className="grid gap-2 md:col-span-full lg:order-first">
            {s.notes.map((x) => (
              <li key={x.text} role={x.tone === "go" ? "status" : undefined} className={`rounded-[18px] px-4 py-3 text-[15px] leading-snug ${TONE[x.tone ?? "plain"]}`}>
                {x.text}
                {x.link && (
                  <>
                    {" "}
                    <Link href={x.link.href} className="font-semibold underline decoration-current/40 underline-offset-4">
                      {x.link.label}
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {side && <Part part={side} className="md:col-span-full lg:col-span-2" />}
        {wide.map((p) => (
          <Part key={p.id} part={p} className="min-w-0 md:col-span-full" />
        ))}
        {thirds.map((p, n) => (
          <Part key={p.id} part={p} className={SPAN[span(thirds.length, n)]} />
        ))}

        {nudge && (
          <div className="md:col-span-full">
            <NudgeCard angle={nudge.angle} headline={nudge.headline} body={nudge.body} cta={nudge.cta} kind={nudge.kind} href={nudge.href} />
          </div>
        )}
        <div className="min-w-0 md:col-span-full">
          <Road stage={s.road} />
        </div>
      </div>
    </div>
  );
}

// three in a row; two share it, and one alone has all of it. four are two and two
const SPAN = { third: "lg:col-span-2", last: "md:col-span-full lg:col-span-2", half: "lg:col-span-3", all: "md:col-span-full" };
function span(n: number, k: number): keyof typeof SPAN {
  if (n === 1) return "all";
  if (n === 2 || n === 4) return "half";
  return n === 3 && k === 2 ? "last" : "third"; // a tablet has two across, so the third takes its own row
}
