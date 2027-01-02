import { notFound } from "next/navigation";
import { ExternalLink, FileText } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { scholarshipView } from "@/lib/app/explore";
import { awardFit } from "@/lib/fit-words";
import { countryName, levelText } from "@/lib/funding-pages";
import { longDay, shortDay } from "@/lib/home-screen";
import { Band, GOLD, Under } from "@/components/ui/band";
import { ButtonLink } from "@/components/ui/button";
import { h2Class, Section } from "@/components/ui/page";
import { ActionIcon, actionRow, actionWords, softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { Facts, Points } from "@/components/apps/facts";
import { ApplyScholarship, FundingStatus } from "../../controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scholarship" };

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// one scholarship they were matched to: what it pays, why them, what it takes, and the button that starts it
export default async function ScholarshipPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { id } = await params;
  const a = await scholarshipView(auth, id);
  if (!a) notFound();
  const past = a.days !== null && a.days < 0;
  const settled = ["applied", "awarded", "not_awarded", "not_for_me"].includes(a.status ?? "");
  const where = a.countries.length ? a.countries.slice(0, 3).map(countryName).join(", ") + (a.countries.length > 3 ? ` and ${a.countries.length - 3} more` : "") : null;
  const facts = [
    a.deadline ? { top: shortDay(a.deadline), under: past ? "its date has passed" : a.days === 0 ? "closes today" : `${a.days} ${a.days === 1 ? "day" : "days"} left`, hot: !past && a.days! <= 14 } : { top: "No date yet", under: "closing date" },
    ...(where ? [{ top: where, under: "where you'd study" }] : []),
    ...(a.places ? [{ top: a.places.toLocaleString("en-US"), under: "places a year" }] : []),
  ].slice(0, 3);
  const title = a.status === "awarded" ? (a.won ? `You won $${a.won.toLocaleString("en-US")}` : "You won it") : a.status === "applied" ? "You applied" : a.applicationId ? "Your agents are on it" : past ? "This round has closed" : a.fit ? awardFit[a.fit] : "A match for you";

  return (
    <>
      <Band sky={GOLD} back={{ href: "/shortlist?view=scholarships", label: "Scholarships" }} title={a.name} under={a.amount ? capital(a.amount) : a.sponsor}>
        <h2 className="font-serif text-[27px] leading-[1.08] lg:text-[31px]">{title}</h2>
        <div className="mt-4">
          <Facts items={facts} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {a.applicationId ? (
            <ButtonLink href={`/applications/${a.applicationId}`} size="lg" className="max-md:w-full">
              Open your application
            </ButtonLink>
          ) : past || settled ? null : a.openTo === false ? (
            <p className="text-[16px] leading-[1.45]">It isn&apos;t open to international students.</p>
          ) : (
            <>
              <ApplyScholarship id={id} className="max-md:w-full" />
              <span className="text-[15px] text-muted">{a.cost.credits} credits. You sign before it&apos;s sent</span>
            </>
          )}
        </div>
      </Band>

      <Under className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-12">
        <div className="min-w-0 space-y-9">
          {a.why.length > 0 && (
            <Section title="Why you">
              <Points kind="yes" items={a.why} />
            </Section>
          )}
          {a.eligibility && (
            <Section title="Who can apply">
              <p className="max-w-[66ch] text-[17px] leading-[1.5]">{a.eligibility}</p>
            </Section>
          )}
          {a.covers.length > 0 && (
            <Section title="What it pays for">
              <Points kind="yes" items={a.covers.map(capital)} />
            </Section>
          )}
          {(a.needs.length > 0 || a.documents.length > 0) && (
            <Section title="What it takes">
              <SoftList>
                {a.needs.map((n) => (
                  <SoftRow key={n} picture={<ThingPic thing="idcard" />} title={capital(n)} />
                ))}
                {a.documents.map((n) => (
                  <SoftRow key={n} picture={<ThingPic thing="docs" />} title={capital(n)} />
                ))}
              </SoftList>
            </Section>
          )}
          {!a.why.length && !a.eligibility && !a.covers.length && !a.needs.length && !a.documents.length && <p className="text-[17px] leading-[1.5] text-muted">Your agents haven&apos;t read more about this one yet. Its own page has the rest.</p>}
        </div>

        <aside className="mt-9 lg:mt-0">
          <section aria-labelledby="about-h" className={`${softClass} px-5 pb-2 pt-3`}>
            <h2 id="about-h" className={`flex min-h-11 items-center ${h2Class}`}>
              Heard back?
            </h2>
            <div className="pb-4 pt-1">
              <FundingStatus id={id} status={a.status === "applying" ? "preparing" : a.status === "not_awarded" ? "lost" : a.status === "not_for_me" ? "declined" : a.status} amount={a.won} />
            </div>
            <ul className="border-t border-soft-line [&>li+li]:border-t [&>li+li]:border-soft-line">
              {a.sponsor && (
                <li className="flex min-h-[56px] items-center justify-between gap-5 text-[16px]">
                  <span className="text-muted">From</span>
                  <span className="text-right font-semibold">{a.sponsor}</span>
                </li>
              )}
              {levelText(a.levels) && (
                <li className="flex min-h-[56px] items-center justify-between gap-5 text-[16px]">
                  <span className="text-muted">For</span>
                  <span className="text-right font-semibold">{levelText(a.levels)}</span>
                </li>
              )}
              {a.url && (
                <li>
                  <a href={a.url} target="_blank" rel="noreferrer" className={actionRow}>
                    <ActionIcon icon={ExternalLink} />
                    <span className={actionWords}>Its official page</span>
                  </a>
                </li>
              )}
              {a.page && (
                <li>
                  <a href={a.page} target="_blank" rel="noreferrer" className={actionRow}>
                    <ActionIcon icon={FileText} />
                    <span className={actionWords}>Our guide to it</span>
                  </a>
                </li>
              )}
            </ul>
            {a.checkedAt && <p className="border-t border-soft-line py-3.5 text-[15px] text-muted">Checked on {longDay(a.checkedAt.slice(0, 10))}</p>}
          </section>
        </aside>
      </Under>
    </>
  );
}
