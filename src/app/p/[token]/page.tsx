import type { Metadata } from "next";
import { calledFrom } from "@/lib/names";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { admin } from "@/lib/supabase/admin";
import { bookOf } from "@/lib/app/shared";
import { loadMove } from "@/lib/move-data";
import { loadProfile } from "@/lib/profile";
import { SITE } from "@/lib/site";
import { bigOf, movingTo } from "@/lib/look-art";
import { TRACK_THING } from "@/lib/move-ui";
import { Band, Under } from "@/components/ui/band";
import { Empty, Section } from "@/components/ui/page";
import { daysUntil } from "@/components/ui/status";
import { SoftList, SoftRow } from "@/components/ui/soft";
import { Wordmark } from "@/components/wordmark";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress", robots: { index: false, follow: false } };

// the page an applicant shares with family or a sponsor (proactive idea, 4 dec 2026): how far their move has come,
// and nothing private (no emails, documents, amounts or addresses). the link is a random token they can switch off
export default async function Progress({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const db = admin();
  const { data: link } = await db.from("progress_links").select("user_id").eq("token", token).is("revoked_at", null).maybeSingle();
  if (!link) notFound();
  const uid = link.user_id as string;
  const [m, { data: prof }, { data: apps }] = await Promise.all([
    loadMove(uid),
    db.from("profiles").select("profile, portal_details").eq("id", uid).maybeSingle(),
    db.from("applications").select("id, created_at, programs(schools(id, name, city, country))").eq("user_id", uid).order("created_at").limit(1000),
  ]);
  const me = loadProfile(prof?.profile).identity;
  const first = calledFrom(prof?.portal_details, me.full_name, me.citizenship) ?? "Your student";
  const d = m.destination;
  const p = m.plan;
  const milestones = p ? p.tasks.filter((t) => ["funding.accept", "visa.doc", "visa.granted", "travel.flight", "travel.housing", "arrival.register", "arrival.first"].includes(t.key)) : [];
  const city = m.settings?.city || d?.city;
  // the picture their school has in their own app
  const mine = ((apps ?? []) as unknown as { id: string; created_at: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } | null } | null }[]).flatMap((a) => (a.programs?.schools ? [{ ...a.programs.schools, at: a.created_at, app: a.id }] : []));
  const theirs = mine.find((s) => s.app === d?.id), look = theirs ? bookOf(mine).of(theirs).look : null;
  const starts = p?.startDate ? new Date(`${p.startDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null;
  // the same count as on their own Home: to the first class, not to the day they land
  const days = p?.startDate ? daysUntil(p.startDate) : null;
  const school = d?.school.split(",")[0].replace(/^University of/, "the University of");
  const shared = (
    <p className="mt-12 text-[15px] leading-[1.4] text-muted">
      Shared by {first} from{" "}
      <a href={SITE.url} className="font-semibold text-foreground underline-offset-4 hover:underline">
        Ivyward
      </a>
      . {first} can switch this page off at any time.
    </p>
  );
  return (
    <div className="app-page min-h-dvh">
      <header className="app-head relative z-30">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center px-5 lg:h-[72px]">
          <Wordmark href="/" />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1120px] pb-16 md:px-5 md:pt-8">
        {d ? (
          <>
            <Band
              sky={movingTo(city, look)}
              over={days && days > 0 ? `${days} day${days === 1 ? "" : "s"} to the first class` : undefined}
              title={`${first} is going to ${school}`}
              under={[d.programme, city ? `in ${city}` : "", starts ? `from ${starts}` : ""].filter(Boolean).join(" ")}
            />
            <Under>
              {p && (
                <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="How far along">
                  {p.tracks.map((t) => (
                    <li key={t.id} className="flex flex-col rounded-[26px] bg-soft p-4 md:p-5">
                      <img src={bigOf(TRACK_THING[t.id])} alt="" className="h-[72px] w-auto self-start object-contain md:h-[92px]" />
                      <span className="mt-4 text-[17px] font-[650] leading-[1.2]">{t.label}</span>
                      <span className="mt-0.5 text-[15.5px] text-muted">{t.done === t.total ? "All done" : `${t.done} of ${t.total} done`}</span>
                      <span aria-hidden className="mt-3 h-[6px] overflow-hidden rounded-full bg-soft-line">
                        <span className="block h-full rounded-full bg-go" style={{ width: `${t.total ? Math.round((t.done / t.total) * 100) : 0}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {milestones.length > 0 && (
                <Section title="On the way" className="mt-10 max-w-[720px]">
                  <SoftList>
                    {milestones.map((t) => (
                      <SoftRow
                        key={t.key}
                        picture={<span className={`grid size-9 place-items-center rounded-full ${t.state === "done" ? "bg-go text-white dark:text-neutral-950" : "border-2 border-soft-line"}`}>{t.state === "done" ? <Check className="size-[18px]" strokeWidth={3} aria-label="Done" /> : null}</span>}
                        title={t.title.replace(/^Offer accepted: .*/, "Offer accepted")}
                      />
                    ))}
                  </SoftList>
                </Section>
              )}
              {shared}
            </Under>
          </>
        ) : (
          <div className="px-5 pt-4 md:px-0">
            <Empty thing="cap" title={`${first} is applying`} body="This page shows the move once a school has said yes." />
            {shared}
          </div>
        )}
      </main>
    </div>
  );
}
