import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarCheck, CalendarPlus, ExternalLink, Laptop } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { programmeView } from "@/lib/app/explore";
import { BAND } from "@/lib/chance-words";
import { longDay, shortDay } from "@/lib/home-screen";
import { ART } from "@/lib/look-art";
import { calendarAccount, gcalReady } from "@/lib/gcal";
import { inviteCode, shareProps } from "@/lib/share-data";
import { admin } from "@/lib/supabase/admin";
import { Band, skyPill, Under } from "@/components/ui/band";
import { ButtonLink } from "@/components/ui/button";
import { Empty, h2Class, Section } from "@/components/ui/page";
import { ActionIcon, actionRow, actionWords, softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { ChanceMark, ChanceParts, keep } from "@/components/apps/chance";
import { Facts, Points } from "@/components/apps/facts";
import { ShareButton } from "@/components/growth/share-school";
import { PrepareButton } from "../../applications/[id]/prepare-button";
import { AskFirst } from "../ask";
import { MoveButton } from "../controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Programme" };

const money = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;
const OPEN = ["researching", "shortlisted", "dropped", "library"];
const SHARE = "id, name, degree, duration_months, tuition_usd, app_fee_usd, test_policy, ielts_min, toefl_min, fee_waiver, deadlines, funding_signals, url, verified_at, schools(name, city, state, country)";

// one programme, before they start it: how likely it is and why, what it asks for and costs, and the button that starts it. the
// same facts as in the phone apps (lib/app/explore), each from the school's own pages
export default async function ProgrammePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ calendar?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { id } = await params;
  const sp = await searchParams;
  const p = await programmeView(auth, id);
  if (!p) notFound();
  if (!OPEN.includes(p.status)) redirect(`/applications/${id}`);

  const days = p.deadline.days, open = days === null || days >= 0;
  const [{ data: raw }, code, calendar] = await Promise.all([
    admin().from("programs").select(SHARE).eq("id", p.programId).maybeSingle(),
    inviteCode(auth.user.id).catch(() => null),
    gcalReady() && days !== null && days >= 0 && p.status === "shortlisted" ? calendarAccount(auth.user.id).then((a) => !!a).catch(() => null) : null,
  ]);
  const share = raw ? shareProps({ ...(raw as unknown as Parameters<typeof shareProps>[0]), school: (raw as unknown as { schools: Parameters<typeof shareProps>[0]["school"] }).schools }, code) : null;
  const art = ART[p.school.look];
  const facts = [
    p.deadline.date ? { top: shortDay(p.deadline.date), under: days! < 0 ? "its date has passed" : days === 0 ? "closes today" : `${days} ${days === 1 ? "day" : "days"} left`, hot: days! >= 0 && days! <= 14 } : { top: p.deadline.note ?? "No date yet", under: "closing date" },
    ...(p.tuition ? [{ top: money(p.tuition.usd), under: p.tuition.per === "year" ? "tuition for a year" : p.tuition.per === "programme" ? "tuition in all" : "tuition" }] : p.costs ? [{ top: "No tuition", under: "only a small fee each semester" }] : []),
    ...(p.fundingLine ? [{ top: p.fundingLine.replace(/^Full funding /, "").replace(/^\w/, (c) => c.toUpperCase()), under: "for full funding" }] : []),
  ].slice(0, 3);
  const band = p.chance.band, asks = p.chance.parts.flatMap((x) => (x.ask ? [x.ask] : []));
  const fact = "flex min-h-[56px] items-center justify-between gap-5 border-t border-soft-line py-3 first:border-t-0";
  const start =
    p.status === "library" ? null : p.status === "dropped" ? (
      <MoveButton id={id} to="shortlisted" label="Put it back on my shortlist" size="lg" className="max-md:w-full" />
    ) : p.status === "researching" ? (
      <MoveButton id={id} to="shortlisted" label="Add to my shortlist" size="lg" className="max-md:w-full" />
    ) : p.cost.balance !== null && p.cost.balance < p.cost.credits && !p.cost.free ? (
      <ButtonLink href="/credits" size="lg" className="max-md:w-full">
        Get credits to start
      </ButtonLink>
    ) : (
      <PrepareButton id={id} replan={false} busy={false} label="Prepare my application" size="lg" className="max-md:w-full" />
    );

  return (
    <div style={{ ["--sky" as string]: art.sky, ["--ring" as string]: `color-mix(in srgb, ${art.sky} 82%, var(--foreground))` }}>
      <Band sky={{ look: p.school.look }} back={{ href: "/shortlist", label: "Shortlist" }} tools={share ? <ShareButton s={share} className={skyPill} /> : null} title={p.school.name.length > 38 ? p.school.short : p.school.name} under={[p.programme, p.place ?? p.school.country].filter(Boolean).join(", ")}>
        <div className="flex items-center gap-4">
          <ChanceMark band={band} />
          <div className="min-w-0">
            <h2 className="font-serif text-[27px] leading-[1.08] lg:text-[31px]">{band ? BAND[band].word : "How likely is it?"}</h2>
            <p className="mt-1 max-w-[46ch] text-[16px] leading-[1.4]">{keep(p.chance.line)}</p>
          </div>
        </div>
        <div className="mt-5">
          <Facts items={facts} />
        </div>
        {start && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            {start}
            {p.status === "shortlisted" && !p.cost.free && <span className="max-w-[24ch] text-[15px] leading-[1.3] text-muted">{p.cost.credits} credits, used when it&apos;s sent</span>}
          </div>
        )}
      </Band>

      <Under className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-12">
        <div className="min-w-0 space-y-9">
          {!open && <p className="rounded-[20px] bg-[color-mix(in_oklab,var(--stop)_8%,var(--background))] px-5 py-4 text-[16px] leading-[1.45]">This round has closed. When the school gives its next date, it shows here.</p>}
          <Section title="Where you stand">
            <ChanceParts parts={p.chance.parts} notes={{ english: p.asks.englishNote, test: p.asks.testNote }} />
            {asks.length > 0 && p.status !== "library" && (
              <div className="mt-4">
                <AskFirst only={asks} />
              </div>
            )}
            <p className="mt-3 max-w-[66ch] text-[15px] leading-[1.45] text-muted">
              {band ? `${BAND[band].word}: ${BAND[band].means.charAt(0).toLowerCase()}${BAND[band].means.slice(1)} ` : ""}This is our reading of the school&apos;s own pages{p.checkedAt ? `, last checked on ${longDay(p.checkedAt.slice(0, 10))}` : ""}, and of what you&apos;ve told us. The school decides.
            </p>
          </Section>
          {p.toCheck.length > 0 && (
            <Section title="Check this first">
              <Points kind="check" items={p.toCheck} />
            </Section>
          )}
          {p.why.length > 0 && (
            <Section title="What your agents noticed">
              <Points kind="yes" items={p.why} />
            </Section>
          )}
          {p.angle && (
            <section aria-labelledby="angle-h" className={`${softClass} flex items-center gap-5 p-5 md:p-6`}>
              <div className="min-w-0 flex-1">
                <h2 id="angle-h" className="text-[16px] font-semibold text-muted">
                  How you&apos;d stand out
                </h2>
                <p className="mt-1.5 max-w-[34ch] font-serif text-[23px] leading-[1.16] md:text-[27px]">{p.angle}</p>
              </div>
              <ThingPic thing="telescope" size={92} />
            </section>
          )}
          {p.asks.documents.length > 0 && (
            <Section title="What to send them">
              <SoftList>
                {p.asks.documents.map((d) => (
                  <SoftRow key={d.id} picture={<ThingPic thing={d.id.includes("passport") ? "passport" : d.id.includes("ref") ? "envelope" : "docs"} />} title={d.state === "optional" ? <>{d.label}<span className="font-normal text-muted sm:hidden"> if you have one</span></> : d.label} detail={d.state === "done" ? null : (d.detail ?? d.unlocks)} side={<span className={`text-[15px] ${d.state === "done" ? "font-semibold text-go" : "text-muted max-sm:hidden"}`}>{d.state === "done" ? "You have it" : d.state === "agents" ? "With your agents" : d.state === "optional" ? "If you have one" : "Needed"}</span>} />
                ))}
              </SoftList>
              <Link href="/documents" className="mt-2 inline-flex min-h-11 items-center text-[15.5px] font-semibold hover:underline">
                Add your documents
              </Link>
            </Section>
          )}
          {(p.fundingWhy || p.awards.length > 0) && (
            <Section title="Paying for it">
              {p.fundingWhy && <p className="max-w-[66ch] text-[17px] leading-[1.5]">{p.fundingWhy}</p>}
              {p.awards.length > 0 && (
                <SoftList className={p.fundingWhy ? "mt-4" : ""}>
                  {p.awards.map((a) => (
                    <SoftRow key={a.name} picture={<ThingPic thing="medal" />} title={a.name} detail={a.amount} href={a.url ?? undefined} external />
                  ))}
                </SoftList>
              )}
            </Section>
          )}
          {p.after && (
            <Section title="After you graduate">
              <p className="max-w-[66ch] text-[17px] leading-[1.5]">{p.after}</p>
            </Section>
          )}
          {!p.why.length && !p.toCheck.length && !p.asks.documents.length && !p.fundingWhy && <Empty title="Your agents are still reading its pages" body="What they find appears here." />}
        </div>

        <aside className="mt-9 lg:mt-0">
          <section aria-labelledby="about-h" className={`${softClass} px-5 pb-2 pt-3 lg:sticky lg:top-[92px]`}>
            <h2 id="about-h" className={`flex min-h-11 items-center ${h2Class}`}>
              The details
            </h2>
            <dl className="text-[16px]">
              {p.rounds.length > 1 &&
                p.rounds.slice(0, 6).map((r) => (
                  <div key={`${r.name}${r.date}`} className={fact}>
                    <dt className="text-muted">
                      {r.name}
                      {r.funding && <span className="block text-[14.5px] font-semibold text-go">Best for funding</span>}
                    </dt>
                    <dd className={`shrink-0 text-right font-semibold tabular ${r.days !== null && r.days < 0 ? "text-muted line-through" : ""}`}>{r.date ? longDay(r.date) : "No date yet"}</dd>
                  </div>
                ))}
              {p.months ? (
                <div className={fact}>
                  <dt className="text-muted">Length</dt>
                  <dd className="text-right font-semibold">{p.months % 12 === 0 ? `${p.months / 12} ${p.months === 12 ? "year" : "years"}` : `${p.months} months`}</dd>
                </div>
              ) : null}
              {p.costs && (
                <div className={fact}>
                  <dt className="text-muted">Tuition</dt>
                  <dd className="max-w-[24ch] text-right font-semibold">{p.costs.charAt(0).toUpperCase() + p.costs.slice(1)}</dd>
                </div>
              )}
              {p.asks.fee !== null && (
                <div className={fact}>
                  <dt className="shrink-0 text-muted">Application fee</dt>
                  <dd className="text-right font-semibold">
                    {p.asks.fee ? `$${p.asks.fee}` : "None"}
                    {p.asks.fee && p.asks.waiver ? <span className="block max-w-[30ch] text-[14.5px] font-normal leading-[1.35] text-muted">{p.asks.waiver}</span> : null}
                  </dd>
                </div>
              )}
              {p.ranking && (
                <div className={fact}>
                  <dt className="text-muted">Ranking</dt>
                  <dd className="max-w-[26ch] text-right font-semibold">{p.ranking}</dd>
                </div>
              )}
              {p.own && (
                <div className={`${fact} !justify-start`}>
                  <Laptop className="size-5 shrink-0 text-muted" aria-hidden />
                  <dd className="text-[15px] leading-[1.4]">Its site only opens in your own browser, so your agents finish this one in your Chrome.</dd>
                </div>
              )}
            </dl>
            <ul className="border-t border-soft-line [&>li+li]:border-t [&>li+li]:border-soft-line">
              {p.url && (
                <li>
                  <a href={p.url} target="_blank" rel="noreferrer" className={actionRow}>
                    <ActionIcon icon={ExternalLink} />
                    <span className={actionWords}>The programme&apos;s page</span>
                  </a>
                </li>
              )}
              {calendar === true || sp.calendar === "connected" ? (
                <li className={`${actionRow} !font-normal`}>
                  <ActionIcon icon={CalendarCheck} />
                  On your calendar
                </li>
              ) : calendar === false ? (
                <li>
                  <a href={`/api/calendar/connect?then=${encodeURIComponent(`/shortlist/${id}`)}`} className={actionRow}>
                    <ActionIcon icon={CalendarPlus} />
                    <span className={actionWords}>Remind me before it closes</span>
                  </a>
                </li>
              ) : null}
              {["shortlisted", "researching"].includes(p.status) && (
                <li>
                  <MoveButton id={id} to="dropped" label="Set it aside" row />
                </li>
              )}
            </ul>
            {p.sources.length > 0 && <p className="border-t border-soft-line py-3.5 text-[15px] text-muted">Checked against {p.sources.length === 1 ? "one official page" : `${p.sources.length} official pages`}</p>}
          </section>
        </aside>
      </Under>
    </div>
  );
}
