import Link from "next/link";
import { ArrowRight, ExternalLink, Link2, Mic, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { loadMove } from "@/lib/move-data";
import { offerViews } from "@/lib/move-view";
import { dayLabel, shift, type MoveTask, type Track } from "@/lib/move-plan";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { monidReady } from "@/lib/monid";
import { walletState } from "@/lib/wallet";
import { safeMarkdown } from "@/lib/markdown-safe";
import { FUNDING_PURPOSES } from "@/lib/billing";
import { SITE } from "@/lib/site";
import { PageHeader, Card, Empty, Notice } from "@/components/ui/page";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { TaskList } from "@/components/move/task-list";
import { OfferCompare } from "@/components/move/offer-compare";
import { OfferLine } from "@/components/move/offer-line";
import { Sponsors } from "@/components/move/sponsors";
import { Travel } from "@/components/move/travel";
import { DraftButton, SaveEvent, ScamCheck, ShareProgress } from "@/components/move/tools";
import { BoardingPass } from "@/components/move/boarding-pass";
import { MoveTabs } from "@/components/move/move-tabs";
import { ThisWeek, type WeekTask } from "@/components/move/this-week";
import { AgentsFeed } from "@/components/move/agents-feed";
import { OwnerKey, Road } from "@/components/move/road";
import { DueList, YearBar } from "@/components/move/money";
import { AiPaused } from "@/components/billing/after-paying";
import { aiStatus } from "@/lib/ai-health";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your move" };

// the Move page (redesign, 4 dec 2026, from the mockup the founder approved): a boarding pass on top, then the move
// in tabs (Overview, Money, Visa, Travel, Settling in, City) instead of one long page. Overview is what matters this
// week, what the agents did, and the road to the first day; each other tab is one part of the move with its own tools

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const DRAFTS = [...new Set(["sponsor_request", "sponsor_followup", "offer_decline", "deferral_request", "deposit_waiver", "loci", ...FUNDING_PURPOSES])];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const h2 = "font-serif text-[26px] leading-tight";

function Doc({ md, title, at }: { md: string; title: string; at?: string }) {
  return (
    <details className="group rounded-2xl border border-line bg-surface p-4 shadow-card">
      <summary className="cursor-pointer list-none font-semibold">
        {title}
        {at && <span className="ml-2 text-[12px] font-normal text-muted">written {new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
        <span className="float-right text-[12px] font-normal text-muted group-open:hidden">Open</span>
      </summary>
      <div className="prose-iv mt-3 text-[14px]" dangerouslySetInnerHTML={{ __html: safeMarkdown(md) }} />
    </details>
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
  const tools = (
    <div className="flex flex-wrap items-start gap-3 border-t border-line pt-6">
      <details id="scam" className="group min-w-[280px] flex-1 rounded-2xl border border-line bg-surface shadow-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold">
          <ShieldCheck className="size-4 text-muted" aria-hidden /> Check a message for scams
        </summary>
        <div className="border-t border-line p-4">
          <ScamCheck shieldOn={!!prof?.scam_shield} gmail={gmail} />
        </div>
      </details>
      {p && (
        <details id="share" className="group min-w-[280px] flex-1 rounded-2xl border border-line bg-surface shadow-card">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold">
            <Link2 className="size-4 text-muted" aria-hidden /> Share your progress
          </summary>
          <div className="border-t border-line p-4">
            <ShareProgress token={(link?.token as string) ?? null} site={SITE.url} />
          </div>
        </details>
      )}
    </div>
  );

  if (!d || !p) {
    return (
      <div className="space-y-8">
        <PageHeader title="Your move" description="Your plan from admission to your first weeks in the new city starts here." />
        {confirmed.length ? (
          <section id="offers" className="space-y-3">
            <h2 className={h2}>Your admissions</h2>
            <p className="text-[14px] text-muted">Confirm an admission with the school&apos;s email or your letter, then accept the offer you choose.</p>
            <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} />
          </section>
        ) : (
          <Empty title="No admissions yet" body="When a school admits you, your agents compare the offers here, then plan your move with you: the money, the visa, travel and your first weeks there." action={<ButtonLink href="/applications">Your applications</ButtonLink>} />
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
      return o ? [{ key: a.id as string, name: o.name, detail: [o.amount_note, o.deadline ? `Closes ${dayLabel(o.deadline)}` : ""].filter(Boolean).join(". "), status: "Found for you", tone: "text-go", href: o.url, external: true, action: "Open" }] : [];
    }),
    ...(drafts ?? [])
      // a sponsor's email lives with the sponsors, below
      .filter((x) => (FUNDING_PURPOSES.includes(x.purpose as string) || x.purpose === "deferral_request") && !String(x.purpose).startsWith("sponsor_"))
      .map((x) => ({ key: x.id as string, name: (x.subject as string) || "A draft for you", detail: "Your agents wrote it from your offer and your profile. It goes from your own email.", status: "Draft ready", tone: "text-signal", href: `/messages?m=${x.id}`, external: false, action: "Read and send" })),
  ];

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="space-y-8">
          <div className="flex flex-wrap items-start gap-5">
            <section aria-labelledby="week-h" id="week" className="min-w-0 flex-[999_1_440px] space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="week-h" className={h2}>
                  {thisWeek ? "This week" : "Next for you"}
                </h2>
                <span className="text-[14px] text-muted">{p.next.length ? `${p.next.length} thing${p.next.length === 1 ? "" : "s"} for you` : "Nothing for you right now"}</span>
              </div>
              <ThisWeek applicationId={d.id} tasks={week} today={m.today} />
            </section>
            <div className="min-w-0 flex-[1_1_300px]">
              <AgentsFeed feed={m.feed} onIt={ai.down ? [] : p.agentsOn.map((t) => t.title)} inPage />
            </div>
          </div>
          <section aria-labelledby="road-h" id="road" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="road-h" className={h2}>
                The road to {city}
              </h2>
              <OwnerKey />
            </div>
            <Road tasks={p.tasks} today={m.today} land={p.arriveBy} city={city} />
          </section>
        </div>
      ),
    },
    {
      id: "money",
      label: "Money",
      badge: needs("funding"),
      content: (
        <div className="space-y-8">
          <div className="flex flex-wrap items-start gap-5">
            <section aria-labelledby="cost-h" className="min-w-0 flex-[999_1_440px] space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h2 id="cost-h" className={h2}>
                {money?.year.total ? `Your first year costs about ${usd(money.year.total)}` : "Your first year"}
              </h2>
              {money?.year.tuition != null && money.year.living != null && (
                <p className="text-[14px] text-muted">
                  Tuition is {usd(money.year.tuition)} and living in {city} about {usd(money.year.living)}
                  {d.livingSource === "government" ? " (the government's minimum until the school's own figure is found)" : ""}. Here&apos;s who covers what so far.
                </p>
              )}
              {money && <YearBar year={money.year} school={school} />}
              {m.gapUsd != null && m.gapUsd > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <DraftButton kind="deposit_waiver" label="Ask to waive or defer the deposit" />
                  <DraftButton kind="deferral" label="Ask to start a term later" reason="I am still securing funding for my studies" />
                </div>
              )}
            </section>
            <section aria-labelledby="gap-h" className="min-w-0 flex-[1_1_340px] space-y-3">
              <h2 id="gap-h" className="font-serif text-[22px] leading-tight">
                Closing the gap
              </h2>
              {gapRows.length ? (
                <ul className="space-y-2.5">
                  {gapRows.map((g) => (
                    <li key={g.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface p-3.5 shadow-card">
                      <span className="min-w-[180px] flex-1">
                        <span className="block text-[14.5px] font-semibold">{g.name}</span>
                        {g.detail && <span className="block text-[13px] text-muted">{g.detail}</span>}
                        <span className={`mt-0.5 block text-[12px] font-semibold ${g.tone}`}>{g.status}</span>
                      </span>
                      {g.href &&
                        (g.external ? (
                          <a href={g.href} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "h-11")}>
                            {g.action} <ExternalLink className="size-3.5" aria-hidden />
                          </a>
                        ) : (
                          <Link href={g.href} className={buttonClass("primary", "md", "h-11")}>
                            {g.action}
                          </Link>
                        ))}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-line bg-surface p-4 text-[14px] text-muted shadow-card">Your agents look for scholarships for admitted students and ask {school} for more aid. What they find shows here.</p>
              )}
            </section>
          </div>

          <section aria-labelledby="sponsors-h" id="sponsors" className="space-y-3">
            <h2 id="sponsors-h" className={h2}>
              Ask people you&apos;ve worked with
            </h2>
            <p className="text-[14px] text-muted">Many employers have an education budget, and a former boss may help. Your agents write each email from your own facts; you read it and send it from your email.</p>
            <Sponsors rows={m.sponsors} ideas={facts.sponsor_ideas ?? []} credits={wallet.balance} />
          </section>

          {money && (
            <section aria-labelledby="due-h" id="due" className="space-y-2 rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h2 id="due-h" className="font-serif text-[22px] leading-tight">
                What&apos;s due, and when
              </h2>
              <p className="text-[13.5px] text-muted">In US dollars unless the school or the government charges in another currency. &ldquo;About&rdquo; means an estimate.</p>
              <DueList rows={money.rows} today={m.today} />
              {money.proof && <p className="rounded-xl bg-neutral-100 p-3.5 text-[14px] text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{money.proof}</p>}
            </section>
          )}

          <details className="group rounded-2xl border border-line bg-surface shadow-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 font-semibold">Every money task</summary>
            <div className="border-t border-line px-4">
              <TaskList applicationId={d.id} tasks={byTrack("funding")} today={m.today} />
            </div>
          </details>
        </div>
      ),
    },
    {
      id: "visa",
      label: "Visa",
      badge: needs("visa"),
      content: (
        <div className="space-y-5">
          {timingNote && <Notice tone={p.visa.risk === "late" ? "stop" : "signal"}>{timingNote}</Notice>}
          <div className="flex flex-wrap items-start gap-5">
            <section aria-labelledby="permit-h" className="min-w-0 flex-[999_1_440px] rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h2 id="permit-h" className={h2}>
                {visa.name}
              </h2>
              <p className="mt-1 mb-2 text-[14px] text-muted">For {dest.name}, step by step, from the government&apos;s own pages. You apply; your agents prepare everything and never fill in government forms for you.</p>
              <TaskList applicationId={d.id} tasks={byTrack("visa").filter((t) => t.step !== "practice")} today={m.today} numbered />
            </section>
            <div className="min-w-0 flex-[1_1_300px] space-y-3">
              {facts.visa ? (
                <Card className="space-y-2 p-5 text-[14px]">
                  <h3 className="font-semibold">Applying from {m.citizenship ?? "your country"}</h3>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                    {facts.visa.where && (
                      <>
                        <dt className="text-muted">Where</dt>
                        <dd>{facts.visa.where}</dd>
                      </>
                    )}
                    {facts.visa.wait && (
                      <>
                        <dt className="text-muted">Wait for a slot</dt>
                        <dd>{facts.visa.wait}</dd>
                      </>
                    )}
                    {facts.visa.processing && (
                      <>
                        <dt className="text-muted">Processing</dt>
                        <dd>{facts.visa.processing}</dd>
                      </>
                    )}
                    {facts.visa.fees.length > 0 && (
                      <>
                        <dt className="text-muted">Fees</dt>
                        <dd>
                          {facts.visa.fees.map((f, i) => (
                            <span key={f.what}>
                              {i ? ", " : ""}
                              {f.url ? (
                                <a href={f.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                                  {f.what} {f.amount}
                                </a>
                              ) : (
                                `${f.what} ${f.amount}`
                              )}
                            </span>
                          ))}
                        </dd>
                      </>
                    )}
                  </dl>
                  {facts.visa.book_url && (
                    <a href={facts.visa.book_url} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "h-11")}>
                      Book your appointment <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  )}
                  <p className="text-[12px] text-muted">Checked {new Date(facts.visa.checked_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} on the official pages. Fees and rules change: confirm before you pay.</p>
                </Card>
              ) : (
                <Card className="p-5 text-[14px] text-muted">Your agents are reading the official pages for where you apply, the fees, the documents and the wait.</Card>
              )}
              {facts.visa?.documents && facts.visa.documents.length > 0 && (
                <Card className="p-5 text-[14px]">
                  <h3 className="font-semibold">Documents to gather</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {facts.visa.documents.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {facts.visa_answers && <Doc md={facts.visa_answers.md} title="Your form, answered from your profile" at={facts.visa_answers.at} />}
              {facts.visa_statement && <Doc md={facts.visa_statement.md} title="Your study plan (a first draft)" at={facts.visa_statement.at} />}
              {facts.sponsor_letter && <Doc md={facts.sponsor_letter.md} title="A letter for your sponsor to sign" at={facts.sponsor_letter.at} />}
              {facts.refusal && (
                <Card className="p-5 text-[14px]">
                  <h3 className="font-semibold text-stop">After the refusal</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {facts.refusal.reasons.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  {facts.refusal.fix.length > 0 && <p className="mt-2">What to show next time: {facts.refusal.fix.join("; ")}.</p>}
                  <p className="mt-2">{facts.refusal.reapply}</p>
                </Card>
              )}
              <Link href={`/practice?kind=visa&app=${d.id}`} className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-[14px] shadow-card transition-colors hover:border-neutral-300 dark:hover:border-neutral-700">
                <Mic className="size-4 text-muted" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Practise your visa interview</span>
                  <span className="text-muted">Ivyward AI plays the officer, with notes on each answer.</span>
                </span>
                <ArrowRight className="size-4 text-muted" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "travel",
      label: "Travel",
      badge: needs("travel"),
      content: (
        <div className="space-y-5">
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
          <details className="group rounded-2xl border border-line bg-surface shadow-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 font-semibold">Every travel task</summary>
            <div className="border-t border-line px-4">
              <TaskList applicationId={d.id} tasks={byTrack("travel")} today={m.today} />
            </div>
          </details>
        </div>
      ),
    },
    {
      id: "settle",
      label: "Settling in",
      badge: needs("settle"),
      content: (
        <div className="flex flex-wrap items-start gap-5">
          <section aria-labelledby="first-h" className="min-w-0 flex-[999_1_440px] rounded-2xl border border-line bg-surface p-5 shadow-card" id="arrival">
            <h2 id="first-h" className={h2}>
              Your first weeks in {city}
            </h2>
            <TaskList applicationId={d.id} tasks={byTrack("settle").filter((t) => t.step !== "events")} today={m.today} />
          </section>
          <div className="min-w-0 flex-[1_1_300px] space-y-3">
            {facts.pack && <Doc md={facts.pack.md} title="Your pre-departure pack" at={facts.pack.at} />}
            {facts.guide && <Doc md={facts.guide.md} title={`Your ${city} guide`} at={facts.guide.at} />}
            {facts.career && <Doc md={facts.career.md} title="A head start on internships" at={facts.career.at} />}
            {!facts.pack && !facts.guide && (
              <Card className="p-5 text-[14px]">
                <h3 className="font-semibold">Ready before you fly</h3>
                <p className="mt-1 text-muted">Your agents write your pre-departure pack a month before you land, and your {city} guide two weeks before.</p>
              </Card>
            )}
            <Card className="p-5 text-[14px]">
              <h3 className="font-semibold">Work while you study</h3>
              <p className="mt-1">{dest.work}</p>
              <p className="mt-1">{dest.postStudy}</p>
              <p className="mt-2 text-[12px] text-muted">
                Rules change: confirm on the{" "}
                {dest.workUrl ? (
                  <a href={dest.workUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    official page
                  </a>
                ) : (
                  "official page"
                )}
                .{d.facts.jobs_url ? " " : ""}
                {d.facts.jobs_url && (
                  <a href={d.facts.jobs_url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    Your school&apos;s student jobs
                  </a>
                )}
              </p>
            </Card>
          </div>
        </div>
      ),
    },
    {
      id: "city",
      label: "City",
      content: (
        <section aria-labelledby="city-h" className="space-y-3">
          <h2 id="city-h" className={h2}>
            What&apos;s on in {city}
          </h2>
          <p className="text-[14px] text-muted">Every week from two weeks before you land, your agents pick events in your field first, then career fairs, student groups and free things{p.arriveBy ? `. Weekly picks start on ${dayLabel(shift(p.arriveBy, -14)!)}` : ""}.</p>
          {m.city.events.length > 0 && (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {m.city.events.map((e) => (
                <li key={e.id} className="space-y-1.5 rounded-2xl border border-line bg-surface p-4 shadow-card">
                  <span className="inline-block rounded-full bg-neutral-100 px-2 py-0.5 text-[12px] font-semibold text-neutral-700 capitalize dark:bg-neutral-800 dark:text-neutral-300">{e.kind}</span>
                  <h3 className="text-[15px] leading-snug font-semibold">
                    {e.url ? (
                      <a href={e.url} target="_blank" rel="noreferrer" className="hover:underline">
                        {e.title}
                      </a>
                    ) : (
                      e.title
                    )}
                  </h3>
                  <p className="text-[13px] text-muted">{[e.starts_at ? new Date(e.starts_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "", e.venue, e.price_note].filter(Boolean).join(", ")}</p>
                  <SaveEvent pickId={e.id} />
                </li>
              ))}
            </ul>
          )}
          {m.city.places.length > 0 && (
            <Card className="p-5">
              <h3 className="font-semibold">People and places</h3>
              <ul className="mt-2 space-y-1.5 text-[14px]">
                {m.city.places.map((x) => (
                  <li key={x.id}>
                    {x.url ? (
                      <a href={x.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                        {x.title}
                      </a>
                    ) : (
                      x.title
                    )}
                    {x.venue ? <span className="text-muted">, {x.venue}</span> : null}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!m.city.events.length && !m.city.places.length && <p className="rounded-2xl border border-line bg-surface p-4 text-[14px] text-muted shadow-card">Your city guide arrives two weeks before you land, with the first week&apos;s events.</p>}
        </section>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {ai.down ? <AiPaused since={ai.since} note="Your plan and its dates still work, and so do reminders. New searches and drafts start when they're back, on their own." /> : null}
      {p.accepted ? (
        <>
          <BoardingPass from={{ city: details.city || m.citizenship || "Home", code: m.settings?.home_airport ?? null }} to={{ city, code: m.settings?.dest_airport ?? null }} sub={`${d.programme}, ${school}`} days={p.countdown?.days ?? null} dates={dates} status={p.status} />
          <OfferLine school={school} acceptedAt={m.acceptedAt} open={others}>
            <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} />
          </OfferLine>
        </>
      ) : (
        <>
          <PageHeader
            eyebrow={<span className="label-mono">Your move</span>}
            title="Choose where you're going"
            description={confirmed.length > 1 ? `${confirmed.length} offers. Compare them, then accept the one you choose; your agents plan the move from there.` : `${d.programme} at ${school}. Accept the offer and your agents plan the move from there.`}
          />
          <section id="offers" className="space-y-3">
            <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} />
          </section>
          <Notice tone="plain">
            Below is the plan for {school}, the offer with the most aid so far. It becomes your plan when you accept an offer, and your agents start on it the same day.
          </Notice>
        </>
      )}
      <MoveTabs tabs={tabs} />
      {tools}
    </div>
  );
}
