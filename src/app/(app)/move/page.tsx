import Link from "next/link";
import { ArrowRight, ExternalLink, Mic } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { loadMove } from "@/lib/move-data";
import { offerViews } from "@/lib/move-view";
import { TRACK_LABEL, type Track } from "@/lib/move-plan";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { monidReady } from "@/lib/monid";
import { walletState } from "@/lib/wallet";
import { safeMarkdown } from "@/lib/markdown-safe";
import { SITE } from "@/lib/site";
import { PageHeader, Section, Card, Empty } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
import { TaskList } from "@/components/move/task-list";
import { OfferCompare } from "@/components/move/offer-compare";
import { Sponsors } from "@/components/move/sponsors";
import { Travel } from "@/components/move/travel";
import { DraftButton, SaveEvent, ScamCheck, ShareProgress } from "@/components/move/tools";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your move" };

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const DRAFTS = ["sponsor_request", "sponsor_followup", "offer_decline", "deferral_request", "deposit_waiver", "loci"];

function Doc({ md, title, at }: { md: string; title: string; at?: string }) {
  return (
    <details className="group rounded-2xl border border-line p-4">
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
  const m = await loadMove(uid);
  const [{ data: prof }, { data: link }, { data: mail }, wallet, { data: drafts }] = await Promise.all([
    db.from("profiles").select("scam_shield, portal_details, profile").eq("id", uid).maybeSingle(),
    db.from("progress_links").select("token").eq("user_id", uid).is("revoked_at", null).limit(1).maybeSingle(),
    db.from("mail_accounts").select("status, scopes").eq("user_id", uid).maybeSingle(),
    walletState(uid).catch(() => ({ balance: 0, held: 0, expiring: null })),
    auth.sb.from("messages").select("id, subject, purpose").eq("direction", "out").eq("status", "draft").in("purpose", DRAFTS).order("created_at", { ascending: false }).limit(10),
  ]);
  const gmail = mail?.status === "active" && String(mail.scopes ?? "").includes("gmail.readonly");
  const d = m.destination;
  const p = m.plan;
  const confirmed = m.offers.rows;

  if (!d || !p) {
    return (
      <div className="space-y-8">
        <PageHeader title="Your move" description="Your plan from admission to your first weeks in the new city starts here." />
        {confirmed.length ? (
          <Section id="offers" title="Your admissions" description="Confirm an admission with the school's email or your letter, then accept the offer you choose.">
            <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} />
          </Section>
        ) : (
          <Empty title="No admissions yet" body="When a school admits you, your agents compare the offers here, then plan your move with you: funding, the visa, travel and your first weeks there." action={<ButtonLink href="/applications">Your applications</ButtonLink>} />
        )}
        <Section id="scam" title="Scam shield" description="Scams aimed at applicants ask for a fee to release a scholarship, or promise a visa for a payment.">
          <ScamCheck shieldOn={!!prof?.scam_shield} gmail={gmail} />
        </Section>
      </div>
    );
  }

  const dest = destinationFor(d.country);
  const visa = visaSteps(d.country);
  const facts = m.settings?.facts ?? {};
  const city = m.settings?.city || d.city || d.school.split(",")[0];
  const byTrack = (t: Track) => p.tasks.filter((x) => x.track === t);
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

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={<span className="label-mono">Your move</span>}
        title={p.accepted ? `${city}${p.countdown && p.countdown.days > 0 ? ` in ${p.countdown.days} day${p.countdown.days === 1 ? "" : "s"}` : ""}` : "Choose where you're going"}
        description={
          p.accepted
            ? `${d.programme} at ${d.school.split(",")[0]}${p.startDate ? `, first day ${new Date(`${p.startDate}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}` : ""}`
            : confirmed.length > 1
              ? `${confirmed.length} offers. Compare them, then accept the one you choose; your agents plan the move from there.`
              : `${d.programme} at ${d.school.split(",")[0]}. Accept the offer and your agents plan the move from there.`
        }
      />

      {p.accepted && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {p.tracks.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
              <span className="block text-[13px] font-medium">{t.label}</span>
              <span className="mt-2 block font-serif text-[28px] leading-none tabular">
                {t.done}
                <span className="text-[16px] text-muted">/{t.total}</span>
              </span>
            </a>
          ))}
        </div>
      )}

      <Section id="offers" title={p.accepted ? "Your offer" : "Your offers"} description={p.accepted ? undefined : "What each costs you a year after aid, when you must reply, and what the country allows. The choice is yours."}>
        <OfferCompare offers={offerViews(confirmed)} cheapest={m.offers.cheapest} line={m.offers.line} />
      </Section>

      <Section id="plan" title="What's next" description="Everything between now and your first weeks there, with who's doing it and by when. Your agents tick what they see happen; tick your own as you go.">
        {p.next.length > 0 && (
          <Card className="p-5">
            <h3 className="mb-1 text-[13px] font-bold uppercase tracking-wide text-muted">Next for you</h3>
            <TaskList applicationId={d.id} tasks={p.next} today={m.today} />
          </Card>
        )}
      </Section>

      <Section id="funding" title={TRACK_LABEL.funding} description={m.gapUsd == null ? "Your agents are adding up tuition, living costs and aid." : m.gapUsd > 0 ? `About ${usd(m.gapUsd)} a year still to find, after your aid, your own budget and pledges.` : "Tuition and living costs look covered by your aid, budget and pledges."}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <TaskList applicationId={d.id} tasks={byTrack("funding")} today={m.today} />
          </Card>
          <div className="space-y-4">
            <Card className="p-5 text-[14px]">
              <h3 className="font-semibold">The numbers, a year</h3>
              <dl className="mt-2 grid grid-cols-2 gap-y-1.5 tabular">
                <dt className="text-muted">Tuition</dt>
                <dd>{d.tuitionUsd != null ? usd(d.tuitionUsd) : "being checked"}</dd>
                <dt className="text-muted">Living costs{d.livingSource === "government" ? " (government minimum)" : ""}</dt>
                <dd>{d.living != null ? usd(d.living) : "being checked"}</dd>
                <dt className="text-muted">Aid offered</dt>
                <dd>{d.aidUsd ? `− ${usd(d.aidUsd)}` : "none yet"}</dd>
                <dt className="text-muted">Your own budget</dt>
                <dd>{m.budgetUsd ? `− ${usd(m.budgetUsd)}` : "not given"}</dd>
                {m.pledgesUsd > 0 && (
                  <>
                    <dt className="text-muted">Pledges (spread over the programme)</dt>
                    <dd>− {usd(m.pledgesUsd / Math.max(1, d.years))}</dd>
                  </>
                )}
                <dt className="font-semibold">Still to find</dt>
                <dd className="font-semibold">{m.gapUsd == null ? "being checked" : usd(m.gapUsd)}</dd>
              </dl>
              {m.gapUsd != null && m.gapUsd > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <DraftButton kind="deposit_waiver" label="Ask to waive or defer the deposit" />
                  <DraftButton kind="deferral" label="Ask to start a term later" reason="I am still securing funding for my studies" />
                </div>
              )}
            </Card>
            {(awards ?? []).length > 0 && (
              <Card className="p-5">
                <h3 className="font-semibold">Awards you can apply for</h3>
                <ul className="mt-2 space-y-2 text-[13.5px]">
                  {(awards ?? []).map((a) => {
                    const o = a.funding_opportunities as unknown as { name: string; amount_note: string | null; deadline: string | null; url: string | null } | null;
                    if (!o) return null;
                    return (
                      <li key={a.id}>
                        {o.url ? (
                          <a href={o.url} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                            {o.name}
                          </a>
                        ) : (
                          <span className="font-medium">{o.name}</span>
                        )}
                        <span className="text-muted">
                          {o.amount_note ? ` · ${o.amount_note}` : ""}
                          {o.deadline ? ` · closes ${new Date(`${o.deadline}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
            {(drafts ?? []).length > 0 && (
              <Card className="p-5">
                <h3 className="font-semibold">Drafts waiting for you</h3>
                <ul className="mt-2 space-y-1.5 text-[13.5px]">
                  {(drafts ?? []).map((x) => (
                    <li key={x.id}>
                      <Link href={`/messages?m=${x.id}`} className="underline underline-offset-2">
                        {x.subject || "Draft"}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      </Section>

      <Section id="sponsors" title="Ask people you've worked with" description="Many employers have an education budget, and a former boss may help. Your agents draft each email from your own facts; you read it and send it from your email.">
        <Sponsors rows={m.sponsors} ideas={facts.sponsor_ideas ?? []} credits={wallet.balance} />
      </Section>

      <Section id="visa" title={visa.name} description={`For ${dest.name}, from the government's own pages. Agents never fill in or submit government forms: you do, with everything prepared.`}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <TaskList applicationId={d.id} tasks={byTrack("visa")} today={m.today} />
          </Card>
          <div className="space-y-4">
            {facts.visa ? (
              <Card className="space-y-2 p-5 text-[14px]">
                <h3 className="font-semibold">For you, from {m.citizenship ?? "your country"}</h3>
                {facts.visa.where && <p>Where you apply: {facts.visa.where}</p>}
                {facts.visa.wait && <p>Published wait for an appointment: {facts.visa.wait}</p>}
                {facts.visa.processing && <p>Processing: {facts.visa.processing}</p>}
                {facts.visa.fees.length > 0 && (
                  <ul className="list-disc pl-5">
                    {facts.visa.fees.map((f) => (
                      <li key={f.what}>
                        {f.what}: {f.amount}{" "}
                        {f.url && (
                          <a href={f.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                            pay here
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {facts.visa.book_url && (
                  <a href={facts.visa.book_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-2">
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
            {facts.visa_answers && <Doc md={facts.visa_answers.md} title="The visa form, answered from your profile" at={facts.visa_answers.at} />}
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
            <Link href={`/practice?kind=visa&app=${d.id}`} className="flex items-center gap-3 rounded-2xl border border-line p-4 text-[14px] transition-colors hover:border-neutral-300 dark:hover:border-neutral-700">
              <Mic className="size-4 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Practise your visa interview</span>
                <span className="text-muted">Ivyward AI plays the officer, with notes on each answer.</span>
              </span>
              <ArrowRight className="size-4 text-muted" aria-hidden />
            </Link>
          </div>
        </div>
      </Section>

      <Section id="travel" title={TRACK_LABEL.travel} description="Your agents look for flights that land a few days before orientation and watch the fares daily. You book the way you choose.">
        <div className="space-y-4">
          <Card className="p-5">
            <TaskList applicationId={d.id} tasks={byTrack("travel")} today={m.today} />
          </Card>
          <Card className="p-5">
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
            />
          </Card>
        </div>
      </Section>

      <Section id="settle" title={TRACK_LABEL.settle} description={`Your first weeks in ${city}.`}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <TaskList applicationId={d.id} tasks={byTrack("settle")} today={m.today} />
          </Card>
          <div className="space-y-4">
            {facts.pack && <Doc md={facts.pack.md} title="Your pre-departure pack" at={facts.pack.at} />}
            {facts.guide && <Doc md={facts.guide.md} title={`Your ${city} guide`} at={facts.guide.at} />}
            {facts.career && <Doc md={facts.career.md} title="A head start on internships" at={facts.career.at} />}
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
      </Section>

      <Section id="city" title={`What's on in ${city}`} description="Picked for you every week from two weeks before you land: conferences and career events in your field first, then student groups, free things and the rest.">
        {m.city.events.length || m.city.places.length ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-semibold">Coming up</h3>
              <ul className="mt-1 divide-y divide-dashed divide-line">
                {m.city.events.map((e) => (
                  <li key={e.id} className="py-2.5 text-[13.5px]">
                    {e.url ? (
                      <a href={e.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                        {e.title}
                      </a>
                    ) : (
                      <span className="font-medium">{e.title}</span>
                    )}
                    <span className="block text-[12.5px] text-muted">{[e.starts_at ? new Date(e.starts_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "", e.venue, e.price_note].filter(Boolean).join(" · ")}</span>
                    <SaveEvent pickId={e.id} />
                  </li>
                ))}
                {!m.city.events.length && <li className="py-2.5 text-[13.5px] text-muted">This week&apos;s events arrive two weeks before you land.</li>}
              </ul>
            </Card>
            <Card className="p-5">
              <h3 className="font-semibold">People and places</h3>
              <ul className="mt-1 space-y-1.5 text-[13.5px]">
                {m.city.places.map((x) => (
                  <li key={x.id}>
                    {x.url ? (
                      <a href={x.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                        {x.title}
                      </a>
                    ) : (
                      x.title
                    )}
                    {x.venue ? <span className="text-muted"> · {x.venue}</span> : null}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ) : (
          <p className="text-[14px] text-muted">Your city guide arrives three weeks before you land, and the weekly events two weeks before.</p>
        )}
      </Section>

      <Section id="scam" title="Scam shield" description="Scams aimed at international students ask for fees to release scholarships, promise visas for a payment, or want a deposit for a room you haven't seen.">
        <ScamCheck shieldOn={!!prof?.scam_shield} gmail={gmail} />
      </Section>

      <Section id="share" title="Share your progress">
        <ShareProgress token={(link?.token as string) ?? null} site={SITE.url} />
      </Section>
    </div>
  );
}
