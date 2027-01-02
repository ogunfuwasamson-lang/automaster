import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { loadMove } from "@/lib/move-data";
import { offerViews } from "@/lib/move-view";
import { dayLabel, shift, type MoveTask, type Track } from "@/lib/move-plan";
import { TRACK_THING, trackTiles } from "@/lib/move-ui";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { monidReady } from "@/lib/monid";
import { walletState } from "@/lib/wallet";
import { safeMarkdown } from "@/lib/markdown-safe";
import { FUNDING_PURPOSES } from "@/lib/billing";
import { daysLeft, schoolBook } from "@/lib/app/shared";
import type { Look } from "@/lib/app/looks";
import { PLACES } from "@/lib/look-art";
import { SITE } from "@/lib/site";
import { Band, Under } from "@/components/ui/band";
import { PageHeader, Empty, h2Class, Notice, Panel, Section } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
import { DayTile, softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { OpenRow } from "@/components/ui/open-row";
import { TaskList } from "@/components/move/task-list";
import { OfferCompare } from "@/components/move/offer-compare";
import { StillWaiting } from "@/components/move/offer-line";
import { Sponsors } from "@/components/move/sponsors";
import { Travel } from "@/components/move/travel";
import { DraftButton, SaveEvent, ScamCheck, ShareProgress } from "@/components/move/tools";
import { Ticket } from "@/components/move/ticket";
import { MoveTabs } from "@/components/move/move-tabs";
import { ThisWeek, type WeekTask } from "@/components/move/this-week";
import { AgentsFeed } from "@/components/move/agents-feed";
import { OwnerKey, Road } from "@/components/move/road";
import { DueList, YearBar } from "@/components/move/money";
import { AiPaused } from "@/components/billing/after-paying";
import { aiStatus } from "@/lib/ai-health";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your move" };

// from a yes to the first day of class: the new city with the days left and the trip as a boarding pass, then the move
// in parts (Overview, Money, Visa, Travel, Settling in, City). Overview is what's next, what the agents did, and the
// whole road; each other part has its own tools

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const DRAFTS = [...new Set(["sponsor_request", "sponsor_followup", "offer_decline", "deferral_request", "deposit_waiver", "loci", ...FUNDING_PURPOSES])];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const big = "font-serif text-[32px] leading-[1.06] lg:text-[40px]";

// something the agents wrote, opened over the page
function Doc({ md, title, at, thing = "docs" }: { md: string; title: string; at?: string; thing?: Parameters<typeof ThingPic>[0]["thing"] }) {
  return (
    <OpenRow picture={<ThingPic thing={thing} />} title={title} detail={at ? `Written ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : undefined} wide>
      <div className="prose-iv text-[16.5px]" dangerouslySetInnerHTML={{ __html: safeMarkdown(md) }} />
    </OpenRow>
  );
}

export default async function MovePage() {
  const auth = await requireUser();
  if (!auth) return null;
  const uid = auth.user.id;
  const db = admin();
  const [m, ai] = await Promise.all([loadMove(uid), aiStatus().catch(() => ({ down: false, since: null }))]);
  const [{ data: prof }, { data: link }, { data: mail }, wallet, { data: drafts }] = await Promise.all([
    db.from("profiles").select("scam_shield, portal_details, profile").eq("id", uid).maybeSingle(),
    db.from("progress_links").select("token").eq("user_id", uid).is("revoked_at", null).limit(1).maybeSingle(),
    db.from("mail_accounts").select("status, scopes").eq("user_id", uid).maybeSingle(),
    walletState(uid).catch(() => ({ balance: 0, held: 0, expiring: null })),
    auth.sb.from("messages").select("id, subject, purpose").eq("direction", "out").eq("status", "draft").in("purpose", DRAFTS).order("created_at", { ascending: false }).limit(12),
  ]);
  const gmail = mail?.status === "active" && String(mail.scopes ?? "").includes("gmail.readonly");
  const d = m.destination;
  const p = m.plan;
  const confirmed = m.offers.rows;
  // each school's colour and landmark, the same as everywhere else
  const [book, { data: placed }] = await Promise.all([schoolBook(auth.sb), auth.sb.from("applications").select("id, programs(schools(id, name, city, country))").in("id", confirmed.map((o) => o.id))]);
  const looks: Record<string, Look> = {};
  for (const a of (placed ?? []) as unknown as { id: string; programs: { schools: Parameters<typeof book.of>[0] } | null }[]) if (a.programs) looks[a.id] = book.of(a.programs.schools).look;
  const compare = <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} looks={looks} />;
  const tools = (
    <Section title="Also here">
      <SoftList>
        <OpenRow id="scam" picture={<ThingPic thing="umbrella" />} title="Is this message a scam?" detail="Check it before you pay anyone" thing="umbrella" wide>
          <ScamCheck shieldOn={!!prof?.scam_shield} gmail={gmail} />
        </OpenRow>
        {p && (
          <OpenRow id="share" picture={<ThingPic thing="chat" />} title="Keep your family up to date" detail={link ? "Your link is on" : "One link, no amounts on it"} thing="chat">
            <ShareProgress token={(link?.token as string) ?? null} site={SITE.url} />
          </OpenRow>
        )}
      </SoftList>
    </Section>
  );
  const yes = confirmed.length === 1 ? `${confirmed[0].school.split(",")[0]} said yes` : `${["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][confirmed.length] ?? confirmed.length} schools said yes`;

  if (!d || !p) {
    return (
      <div className="space-y-10">
        {confirmed.length ? (
          <section id="offers">
            <PageHeader thing="cap" title={yes} description="Confirm it with the school's email or your letter, then accept the one you choose." />
            {compare}
          </section>
        ) : (
          <>
            <PageHeader title="Your move" />
            <Empty thing="suitcase" title="This opens with your first yes" body="When a school offers you a place, your agents plan the money, the visa, the flight and your first weeks here." action={<ButtonLink href="/applications">See your applications</ButtonLink>} />
          </>
        )}
        {tools}
      </div>
    );
  }

  const dest = destinationFor(d.country, d.city || d.school);
  const visa = visaSteps(d.country);
  const facts = m.settings?.facts ?? {};
  const city = m.settings?.city || d.city || d.school.split(",")[0];
  const school = d.school.split(",")[0];
  const byTrack = (t: Track) => p.tasks.filter((x) => x.track === t).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const { data: awards } = await auth.sb.from("user_funding").select("id, status, funding_opportunities(name, amount_note, deadline, url)").eq("application_id", d.id).limit(20);
  const details = (prof?.portal_details ?? {}) as Record<string, string | undefined>;
  const traveller = {
    name: [details.legal_first_name, details.legal_middle_name, details.legal_last_name].filter(Boolean).join(" "),
    dob: details.date_of_birth ?? "",
    email: details.email ?? auth.user.email ?? "",
    phone: details.phone ?? "",
    nationality: details.passport_country ?? m.citizenship ?? "",
    passport_expiry: details.passport_expiry ?? "",
    gender: details.gender ?? "",
  };

  // where each "this week" button goes: the official page, the draft to read, or the tab that does it
  const sponsorDraft = (drafts ?? []).find((x) => x.purpose === "sponsor_request");
  const go = (t: MoveTask): WeekTask["go"] => {
    if ((t.cta === "Open the official page" || t.cta === "Read the rules") && t.official) return { href: t.official, external: true };
    if (t.cta === "Read and send" && sponsorDraft) return { href: `/messages?m=${sponsorDraft.id}` };
    if (t.cta === "Sign up" && d.facts.pickup_url) return { href: d.facts.pickup_url, external: true };
    if (t.cta === "See your options" && d.facts.housing_url) return { href: d.facts.housing_url, external: true };
    if (!t.href) return null;
    return { href: t.href.startsWith("/move#") ? t.href.slice(5) : t.href };
  };
  const week: WeekTask[] = p.next.map((t) => ({ ...t, go: go(t) }));
  const soon = shift(m.today, 7)!;
  const thisWeek = p.next.some((t) => t.state === "late" || (t.due && t.due <= soon));
  const needs = (tr: Track) => p.tasks.filter((t) => t.track === tr && t.owner === "you" && (t.state === "late" || (t.state === "todo" && !!t.due && t.due <= soon))).length;

  // the boarding pass
  const granted = p.tasks.find((t) => t.key === "visa.granted")?.state === "done";
  const fly = m.trips.flights.find((f) => f.chosen_at && f.starts_at)?.starts_at?.slice(0, 10) ?? null;
  const decision = p.visa.expected ?? p.visa.decisionBy;
  const dates = [
    granted ? { label: `${cap(p.visa.word)}`, value: "Granted" } : decision ? { label: `${cap(p.visa.word)} decision`, value: `about ${dayLabel(decision)}` } : null,
    fly ? { label: "You fly", value: dayLabel(fly) } : p.arriveBy ? { label: "Land by", value: dayLabel(p.arriveBy) } : null,
    p.orientation && p.orientation !== p.startDate ? { label: "Orientation", value: dayLabel(p.orientation) } : null,
    p.startDate ? { label: "First class", value: dayLabel(p.startDate) } : null,
  ].filter((x): x is { label: string; value: string } => !!x);
  const others = confirmed.filter((o) => o.id !== d.id && o.status === "admitted").map((o) => ({ id: o.id, school: o.school.split(",")[0], acceptBy: o.acceptBy }));

  // the visa's timing, in words
  const applyDue = p.tasks.find((t) => t.key === "visa.apply" || t.key === "visa.form")?.due ?? p.visa.applyBy;
  const behind = !!p.visa.expected && !!p.visa.decisionBy && p.visa.expected > p.visa.decisionBy;
  const clock = `${cap(dest.name)} takes about ${p.visa.processingWeeks} weeks to decide after your appointment, and a slot takes about ${p.visa.waitWeeks}${p.visa.checked ? "" : " (planning figures until your agents check the published times)"}.`;
  const timingNote =
    p.visa.risk === "late"
      ? `Your ${p.visa.word} may come after you need to fly: about ${dayLabel(p.visa.expected!)} at today's times. ${p.visa.applied ? "" : `Apply as soon as you can, by ${dayLabel(applyDue!)} at the latest, and `}book a fare you can change. If it runs late, your agents can ask ${school} about starting a term later.`
      : p.visa.risk === "tight"
        ? p.visa.applied
          ? `Your ${p.visa.word} is likely around ${dayLabel(p.visa.expected!)}, after the best time to book. Book a fare you can change.`
          : `The timing is tight. ${clock} Apply by ${dayLabel(applyDue!)}.${behind ? ` Even then the decision is likely around ${dayLabel(p.visa.expected!)}, after the best time to book, so book a fare you can change.` : ` That brings the decision by ${dayLabel(p.visa.decisionBy!)}, in time to book your flight.`}`
        : null;

  const money = m.money;
  const gapRows = [
    ...(awards ?? []).flatMap((a) => {
      const o = a.funding_opportunities as unknown as { name: string; amount_note: string | null; deadline: string | null; url: string | null } | null;
      return o ? [{ key: a.id as string, name: o.name, detail: [o.amount_note, o.deadline ? `Closes ${dayLabel(o.deadline)}` : ""].filter(Boolean).join(". "), thing: "medal" as const, href: o.url, external: true, action: "Open" }] : [];
    }),
    ...(drafts ?? [])
      // a sponsor's email lives with the sponsors, below
      .filter((x) => (FUNDING_PURPOSES.includes(x.purpose as string) || x.purpose === "deferral_request") && !String(x.purpose).startsWith("sponsor_"))
      .map((x) => ({ key: x.id as string, name: (x.subject as string) || "A draft for you", detail: "Written for you to read and send", thing: "envelope" as const, href: `/messages?m=${x.id}`, external: false, action: "Read and send" })),
  ];

  const fares = m.trips.flights.filter((f) => f.price != null).sort((x, y) => Number(x.price) - Number(y.price))[0];
  const lowest = fares ? ((fares.currency ?? "USD").toUpperCase() === "USD" ? usd(Number(fares.price)) : `${fares.currency} ${Math.round(Number(fares.price)).toLocaleString("en-US")}`) : null;
  const tiles = trackTiles({ plan: p, today: m.today, gapUsd: m.gapUsd, cheapest: lowest, homeAirport: m.settings?.home_airport ?? null, city, events: m.city.events.length });
  const checked = facts.visa ? new Date(facts.visa.checked_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
  const visaFacts: [string, React.ReactNode][] = facts.visa
    ? ([
        ["Where", facts.visa.where],
        ["Wait for a slot", facts.visa.wait],
        ["How long it takes", facts.visa.processing],
        [
          "Fees",
          facts.visa.fees.length
            ? facts.visa.fees.map((f) => (
                <span key={f.what} className="block">
                  {f.url ? (
                    <a href={f.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                      {f.what}, {f.amount}
                    </a>
                  ) : (
                    `${f.what}, ${f.amount}`
                  )}
                </span>
              ))
            : null,
        ],
      ] as [string, React.ReactNode][]).filter(([, v]) => !!v)
    : [];

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="space-y-10">
          <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_400px]">
            <Section title={thisWeek ? "This week" : "Next for you"} count={p.next.length || undefined} id="week">
              <ThisWeek applicationId={d.id} tasks={week} today={m.today} />
            </Section>
            <div className="space-y-9">
              <Section title="Getting you there">
                <ul className="grid grid-cols-2 gap-3">
                  {tiles.map((t) => (
                    <li key={t.track}>
                      <a href={`#${t.hash}`} className={`${softClass} group flex h-full min-h-[158px] flex-col p-4 transition-colors hover:bg-soft-line/60`}>
                        <span className="flex items-start justify-between gap-2">
                          <ThingPic thing={TRACK_THING[t.track]} size={52} />
                          {(t.status === "late" || t.status === "needs") && <span aria-hidden className={`mt-1.5 size-2.5 rounded-full ${t.status === "late" ? "bg-stop" : "bg-signal"}`} />}
                        </span>
                        <span className="mt-auto pt-3 text-[15px] text-muted">{t.label}</span>
                        <span className="mt-0.5 text-[16.5px] font-[650] leading-[1.25]">{t.main}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Section>
              <AgentsFeed feed={m.feed} onIt={ai.down ? [] : p.agentsOn.map((t) => t.title)} limit={4} />
            </div>
          </div>
          <Section title={`The road to ${city}`} id="road" action={<span className="max-md:hidden"><OwnerKey /></span>}>
            <div className="mb-3 md:hidden">
              <OwnerKey />
            </div>
            <Road tasks={p.tasks} today={m.today} land={p.arriveBy} city={city} />
          </Section>
          {p.accepted && (
            <Section title={confirmed.length > 1 ? "Your offers" : "Your offer"} id="offers">
              {compare}
            </Section>
          )}
        </div>
      ),
    },
    {
      id: "money",
      label: "Money",
      badge: needs("funding"),
      content: (
        <div className="space-y-10">
          <section aria-labelledby="cost-h" className={`${softClass} p-5 md:p-8`}>
            <div className="flex items-start justify-between gap-5">
              <div className="min-w-0">
                <h2 id="cost-h" className={`${big} max-w-[18ch]`}>
                  {money?.year.total ? `Your first year costs about ${usd(money.year.total)}` : "Your first year"}
                </h2>
                {money?.year.tuition != null && money.year.living != null && (
                  <p className="mt-2.5 max-w-[60ch] text-[16.5px] leading-[1.45] text-muted">
                    {usd(money.year.tuition)} for tuition and about {usd(money.year.living)} to live in {city}
                    {d.livingSource === "government" ? " (the government's minimum, until the school's own figure is found)" : ""}.
                  </p>
                )}
              </div>
              <ThingPic thing="coins" size={104} />
            </div>
            {money && (
              <div className="mt-6">
                <YearBar year={money.year} school={school} />
              </div>
            )}
            {m.gapUsd != null && m.gapUsd > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                <DraftButton kind="deposit_waiver" label="Ask to waive the deposit" />
                <DraftButton kind="deferral" label="Ask to start a term later" reason="I am still securing funding for my studies" />
              </div>
            )}
          </section>
          <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-2">
            <div className="space-y-9">
              <Section title="Closing the gap">
                {gapRows.length ? (
                  <SoftList>
                    {gapRows.map((g) => (
                      <SoftRow key={g.key} picture={<ThingPic thing={g.thing} />} title={g.name} detail={g.detail} href={g.href ?? undefined} external={g.external} />
                    ))}
                  </SoftList>
                ) : (
                  <p className="text-[16px] leading-[1.45] text-muted">Your agents look for scholarships for admitted students and ask {school} for more aid. What they find shows here.</p>
                )}
              </Section>
              <Section title="People who could help" id="sponsors" description="Many employers pay towards studies, and a former boss may help. Your agents write each email. You read it, and it goes from your address.">
                <Sponsors rows={m.sponsors} ideas={facts.sponsor_ideas ?? []} credits={wallet.balance} />
              </Section>
            </div>
            <div className="space-y-9">
              {money && (
                <Section title="What to pay, and when" id="due">
                  <DueList rows={money.rows} today={m.today} />
                  {money.proof && <p className="mt-4 text-[16px] leading-[1.45]">{money.proof}</p>}
                  <p className="mt-2 text-[15px] text-muted">In US dollars, unless the school or the government charges in another currency.</p>
                </Section>
              )}
              <Section title="Every step">
                <TaskList applicationId={d.id} tasks={byTrack("funding")} today={m.today} />
              </Section>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "visa",
      label: "Visa",
      badge: needs("visa"),
      content: (
        <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-labelledby="permit-h">
            <div className="flex items-center justify-between gap-5">
              <div className="min-w-0">
                <h2 id="permit-h" className={big}>
                  {visa.name}
                </h2>
                <p className="mt-2 max-w-[56ch] text-[16.5px] leading-[1.45] text-muted">You apply. Your agents prepare everything, from the government&apos;s own pages.</p>
              </div>
              <ThingPic thing="passport" size={104} />
            </div>
            {timingNote && (
              <Notice tone={p.visa.risk === "late" ? "stop" : "signal"} className="mt-5">
                {timingNote}
              </Notice>
            )}
            <div className="mt-6">
              <TaskList applicationId={d.id} tasks={byTrack("visa").filter((t) => t.step !== "practice")} today={m.today} numbered />
            </div>
          </section>
          <div className="space-y-4">
            <SoftList>
              <SoftRow picture={<ThingPic thing="mic" />} title="Practise with the officer" detail="Seven questions, with notes on each answer" href={`/practice?kind=visa&app=${d.id}`} />
              {facts.visa_answers && <Doc md={facts.visa_answers.md} title="Your form, answered" at={facts.visa_answers.at} thing="pen" />}
              {facts.visa_statement && <Doc md={facts.visa_statement.md} title="Your study plan, a first draft" at={facts.visa_statement.at} thing="book" />}
              {facts.sponsor_letter && <Doc md={facts.sponsor_letter.md} title="A letter for your sponsor to sign" at={facts.sponsor_letter.at} thing="envelope" />}
            </SoftList>
            {facts.refusal && (
              <Panel tone="stop" className="p-5 text-[16px] leading-[1.45] md:p-6">
                <h3 className={h2Class}>After the refusal</h3>
                <ul className="mt-2 space-y-1.5">
                  {facts.refusal.reasons.map((x) => (
                    <li key={x} className="flex gap-3">
                      <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-stop" aria-hidden />
                      {x}
                    </li>
                  ))}
                </ul>
                {facts.refusal.fix.length > 0 && <p className="mt-3">What to show next time: {facts.refusal.fix.join("; ")}.</p>}
                <p className="mt-2">{facts.refusal.reapply}</p>
              </Panel>
            )}
            {facts.visa ? (
              <div className={`${softClass} p-5 md:p-6`}>
                <h3 className={h2Class}>Applying from {m.citizenship ?? "your country"}</h3>
                <dl className="mt-1.5">
                  {visaFacts.map(([k, v]) => (
                    <div key={k} className="border-t border-soft-line py-3 first:border-t-0">
                      <dt className="text-[15px] text-muted">{k}</dt>
                      <dd className="mt-0.5 text-[16.5px] font-medium leading-[1.4]">{v}</dd>
                    </div>
                  ))}
                </dl>
                {facts.visa.book_url && (
                  <ButtonLink href={facts.visa.book_url} external className="mt-1 w-full" size="lg">
                    Book your appointment <ExternalLink className="size-4" aria-hidden />
                  </ButtonLink>
                )}
                <p className="mt-3 text-[15px] leading-[1.4] text-muted">Checked on {checked}. Fees and rules change, so look again before you pay.</p>
              </div>
            ) : (
              <p className="px-1 text-[16px] leading-[1.45] text-muted">Your agents are reading the official pages for where you apply, the fees, the papers and the wait.</p>
            )}
            {facts.visa?.documents && facts.visa.documents.length > 0 && (
              <div className={`${softClass} p-5 md:p-6`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className={h2Class}>Papers to bring</h3>
                  <ThingPic thing="docs" size={56} />
                </div>
                <ul className="mt-1.5 space-y-2 text-[16.5px] leading-[1.4]">
                  {facts.visa.documents.map((x) => (
                    <li key={x} className="flex gap-3">
                      <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: "travel",
      label: "Travel",
      badge: needs("travel"),
      content: (
        <div className="space-y-10">
          <Travel
            settings={{ home: m.settings?.home_airport ?? null, dest: m.settings?.dest_airport ?? null, arriveBy: m.settings?.arrive_by ?? p.arriveBy, mode: m.settings?.booking_mode ?? null }}
            flights={m.trips.flights}
            stays={m.trips.stays}
            cars={m.trips.cars}
            booking={m.trips.booking}
            watch={m.trips.watch}
            live={monidReady()}
            traveller={traveller}
            pickup={{ kind: d.facts.pickup === "offered" || d.facts.pickup === "none" ? d.facts.pickup : null, note: d.facts.pickup_note ?? null, url: d.facts.pickup_url ?? null }}
            housing={{ deadline: d.facts.housing_deadline ?? null, url: d.facts.housing_url ?? null }}
            carCountry={dest.carCountry}
            changeable={p.tasks.find((t) => t.key === "travel.flight")?.title === "Book a changeable fare"}
            word={p.visa.word}
          />
          <Section title="Every step" className="max-w-3xl">
            <TaskList applicationId={d.id} tasks={byTrack("travel")} today={m.today} />
          </Section>
        </div>
      ),
    },
    {
      id: "settle",
      label: "Settling in",
      badge: needs("settle"),
      content: (
        <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-labelledby="first-h" id="arrival">
            <h2 id="first-h" className={`${big} mb-6`}>
              Your first weeks in {city}
            </h2>
            <TaskList applicationId={d.id} tasks={byTrack("settle").filter((t) => t.step !== "events")} today={m.today} />
          </section>
          <div className="space-y-4">
            {facts.pack || facts.guide || facts.career ? (
              <SoftList>
                {facts.pack && <Doc md={facts.pack.md} title="Before you fly" at={facts.pack.at} thing="suitcase" />}
                {facts.guide && <Doc md={facts.guide.md} title={`Your ${city} guide`} at={facts.guide.at} thing="pin" />}
                {facts.career && <Doc md={facts.career.md} title="A head start on internships" at={facts.career.at} thing="briefcase" />}
              </SoftList>
            ) : (
              <div className={`${softClass} flex items-center gap-4 p-5 md:p-6`}>
                <p className="min-w-0 flex-1 text-[16.5px] leading-[1.45]">Your agents write what to pack and do a month before you land, and your {city} guide two weeks before.</p>
                <ThingPic thing="suitcase" size={72} />
              </div>
            )}
            <div className={`${softClass} p-5 text-[16px] leading-[1.45] md:p-6`}>
              <h3 className={h2Class}>Working while you study</h3>
              <p className="mt-2">{dest.work}</p>
              <p className="mt-2">{dest.postStudy}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {dest.workUrl && (
                  <ButtonLink href={dest.workUrl} external variant="secondary">
                    Official page <ExternalLink className="size-4" aria-hidden />
                  </ButtonLink>
                )}
                {d.facts.jobs_url && (
                  <ButtonLink href={d.facts.jobs_url} external variant="secondary">
                    Your school&apos;s student jobs <ExternalLink className="size-4" aria-hidden />
                  </ButtonLink>
                )}
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "city",
      label: "City",
      content: (
        <section aria-labelledby="city-h">
          <div className="relative isolate flex min-h-[392px] flex-col overflow-hidden rounded-[28px] bg-[#64a8e3] p-6 text-[#0b2440] md:min-h-[400px] md:rounded-[32px] md:p-10">
            <img src={PLACES.street} alt="" className="pointer-events-none absolute -z-10 h-auto max-w-none max-md:bottom-[-92px] max-md:left-1/2 max-md:w-[440px] max-md:-translate-x-1/2 max-md:[mask-image:linear-gradient(to_bottom,transparent_12%,#000_34%)] md:bottom-[-16%] md:right-0 md:w-[54%] md:[mask-image:linear-gradient(90deg,transparent,#000_32%)]" />
            <h2 id="city-h" className="max-w-[13ch] font-serif text-[36px] leading-[1.04] lg:text-[54px]">
              What&apos;s on in {city}
            </h2>
            <p className="mt-3 max-w-[36ch] text-[17px] font-medium leading-[1.35] lg:text-[19px]">Events in your field first, then career fairs, student groups and free things.</p>
          </div>
          <div className="mt-8 grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_400px]">
            {m.city.events.length > 0 ? (
              <SoftList>
                {m.city.events.map((e) => (
                  <SoftRow
                    key={e.id}
                    picture={e.starts_at ? <DayTile day={e.starts_at} /> : <ThingPic thing="calendar" />}
                    title={
                      e.url ? (
                        <a href={e.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                          {e.title}
                        </a>
                      ) : (
                        e.title
                      )
                    }
                    detail={[cap(e.kind), e.venue, e.price_note].filter(Boolean).join(", ")}
                    side={<SaveEvent pickId={e.id} />}
                  />
                ))}
              </SoftList>
            ) : (
              <p className="text-[16.5px] leading-[1.45] text-muted">{p.arriveBy ? `The first week's events arrive on ${dayLabel(shift(p.arriveBy, -14)!)}, two weeks before you land.` : "The first week's events arrive two weeks before you land."}</p>
            )}
            {m.city.places.length > 0 && (
              <Section title="People and places">
                <SoftList>
                  {m.city.places.map((x) => (
                    <SoftRow key={x.id} title={x.title} detail={x.venue} href={x.url ?? undefined} external />
                  ))}
                </SoftList>
              </Section>
            )}
          </div>
        </section>
      ),
    },
  ];

  if (!p.accepted)
    return (
      <div className="space-y-9">
        {ai.down ? <AiPaused since={ai.since} note="Your plan and its dates still work, and so do reminders. New searches and drafts start when they're back." /> : null}
        <section id="offers">
          <PageHeader thing="cap" title={yes} description={confirmed.length > 1 ? "Look at them side by side. Accept one, and your agents plan the move." : "Accept it, and your agents plan the move."} />
          {compare}
        </section>
        <div>
          <p className="mb-2 max-w-[66ch] text-[16.5px] leading-[1.45] text-muted">
            <span className="font-semibold text-foreground">If you choose {school}, this is the plan.</span> Your agents start on it the day you accept.
          </p>
          <MoveTabs tabs={tabs} />
        </div>
        {tools}
      </div>
    );

  // the same count as on Home (lib/home-data): to the first class, or to landing when that's all we know
  const days = p.startDate ? daysLeft(p.startDate, m.today) : (p.countdown?.days ?? null);
  const until = `day${days === 1 ? "" : "s"} to ${p.startDate ? "your first class" : city}`;
  return (
    <>
      <Band
        sky={{ scene: "city" }}
        title={days != null && days >= 0 ? String(days) : `You're in ${city}`}
        spoken={days != null && days >= 0 ? `${days} ${until}` : undefined}
        under={days != null && days >= 0 ? until : `${d.programme}, ${school}`}
      >
        <Ticket from={{ city: details.city || m.citizenship || "Home", code: m.settings?.home_airport ?? null }} to={{ city, code: m.settings?.dest_airport ?? null }} dates={dates} status={p.status} />
      </Band>
      <Under className="space-y-8 !pt-3 md:!pt-5">
        {ai.down ? <AiPaused since={ai.since} note="Your plan and its dates still work, and so do reminders. New searches and drafts start when they're back." /> : null}
        <StillWaiting open={others} />
        <MoveTabs tabs={tabs} />
        {tools}
      </Under>
    </>
  );
}
