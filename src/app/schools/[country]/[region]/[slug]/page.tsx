import { CHINA_CSC, FRANCE_EEF } from "@/content/landing-faq";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UNIVERSITIES } from "@/content/universities";
import { ArticleJsonLd, Script } from "@/components/seo/json-ld";
import { ShareRow } from "@/components/growth/share-row";
import { Band, Body, Cta, Faq, Helper, LibraryShell, Related, ShortAnswer, longDate } from "@/components/library/library";
import { COUNTRY_NAME, COUNTRY_SLUG, SLUG_COUNTRY, controlLabel, findSchool, inRegion, regionLabel, registryName, schoolPath, worthIndexing, type DirSchool } from "@/lib/directory";
import { schoolCopy } from "@/lib/directory-copy";
import { FACTS_SOURCE, factsFaq, factsSentence, majorCount, pct, range, schoolFacts, usd, type Requirement, type SchoolFacts } from "@/lib/school-facts";
import { SITE } from "@/lib/site";
import { metaDescription, pageTitle } from "@/lib/meta-text";
import { SIGNUP } from "@/components/site/bits";

// one page per degree-granting institution in the official registries: the facts we hold, the official links,
// and how applying from abroad works there. rendered on first visit and kept for a day.
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ country: string; region: string; slug: string }> };

async function get(params: P["params"]) {
  const { country, region, slug } = await params;
  const c = SLUG_COUNTRY[country];
  if (!c) return null;
  return findSchool(c, region, slug);
}

const title = (s: DirSchool) => `How to apply to ${s.name}`;
const VISA_NAME: Record<DirSchool["country"], string> = { US: "F-1", GB: "UK Student", CA: "Canadian study permit", AU: "Student (subclass 500)", FR: "French student", CN: "Chinese X1 student" };

function place(s: DirSchool) {
  return [s.city, regionLabel(s.country, s.region), COUNTRY_NAME[s.country]].filter(Boolean).join(", ");
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = await get(params);
  if (!s) return {};
  const f = schoolFacts(s);
  const covers = f ? [f.admissions?.open ? "open admission" : f.admissions?.rate != null ? "acceptance rate" : "", f.admissions?.toefl ? "TOEFL" : "", f.cost?.tuition ? "cost per year" : "", majorCount(f) ? "majors" : ""].filter(Boolean) : [];
  const description = metaDescription(
    covers.length
      ? `How to apply to ${s.name} in ${place(s)} from abroad: ${covers.join(", ")}, official links and the F-1 visa steps.`
      : `How to apply to ${s.name}${s.nameLocal && s.nameLocal !== s.name ? ` (${s.nameLocal})` : ""} in ${place(s)} from abroad: the official links, what to prepare, and the ${VISA_NAME[s.country]} visa steps.`,
  );
  return {
    title:
      s.nameLocal && s.nameLocal !== s.name
        ? pageTitle(`How to apply to ${s.name} (${s.nameLocal})`, `How to apply to ${s.name}`, `Apply to ${s.name}`, s.name)
        : pageTitle(`How to apply to ${s.name}: admissions, international applicants`, `How to apply to ${s.name}: international applicants`, `How to apply to ${s.name}`, `Apply to ${s.name}`, s.name),
    description,
    alternates: { canonical: schoolPath(s) },
    openGraph: { type: "article", title: title(s), description, url: schoolPath(s) },
    robots: worthIndexing(s) ? undefined : { index: false, follow: true },
  };
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-3 border-b border-line py-3 text-[15px] last:border-0 sm:grid-cols-[11rem_1fr]">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Out({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="break-all text-brand underline decoration-current/30 underline-offset-4 hover:decoration-current">
      {href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
    </a>
  );
}

const REQ_LABEL: Record<Requirement, string> = { required: "Required", considered: "Considered, not required" };

// the figures IPEDS holds for a US school, section by section; a section with nothing in it is left off
function FactSections({ name, f }: { name: string; f: SchoolFacts }) {
  const a = f.admissions;
  const c = f.cost;
  const st = f.students;
  const o = f.outcomes;
  const admissions = a && (a.open || a.rate != null || a.satRW || a.satMath || a.act || a.toefl || a.essay || a.recommendations || a.tests);
  const cost = c && (c.tuition || c.roomBoard || c.total);
  const students = (st && (st.undergrads || st.international != null || st.perTeacher)) || f.campus?.housing;
  const outcomes = o && (o.graduation != null || o.retention != null);
  const n = majorCount(f);
  if (!admissions && !cost && !students && !outcomes && !n) return null;
  return (
    <>
      {admissions && (
        <section aria-labelledby="admissions-h" className="mt-10">
          <h2 id="admissions-h" className="font-serif text-[26px]">
            Admissions
          </h2>
          <dl className="mt-3 rounded-2xl border border-line bg-surface px-5">
            {a.open ? <Fact label="Admission">Open admission: students who meet the basic entry requirements are admitted</Fact> : a.rate != null && <Fact label="Acceptance rate">{`${pct(a.rate)} of ${a.applied ? a.applied.toLocaleString("en-US") + " " : ""}first-year applicants (fall 2023)`}</Fact>}
            {a.satRW && <Fact label="SAT reading and writing">{`${range(a.satRW)} (middle half of admitted students)`}</Fact>}
            {a.satMath && <Fact label="SAT math">{`${range(a.satMath)} (middle half)`}</Fact>}
            {a.act && <Fact label="ACT composite">{`${range(a.act)} (middle half)`}</Fact>}
            {a.satSubmitting != null && <Fact label="Students sending SAT scores">{`${a.satSubmitting}%`}</Fact>}
            {a.tests && <Fact label="SAT or ACT scores">{REQ_LABEL[a.tests]}</Fact>}
            {a.toefl && <Fact label="TOEFL">{REQ_LABEL[a.toefl]}</Fact>}
            {a.essay && <Fact label="Personal statement">{REQ_LABEL[a.essay]}</Fact>}
            {a.recommendations && <Fact label="Recommendations">{REQ_LABEL[a.recommendations]}</Fact>}
          </dl>
        </section>
      )}
      {cost && (
        <section aria-labelledby="cost-h" className="mt-10">
          <h2 id="cost-h" className="font-serif text-[26px]">
            Cost per year
          </h2>
          <dl className="mt-3 rounded-2xl border border-line bg-surface px-5">
            {c.tuition && <Fact label="Tuition and fees">{`${usd(c.tuition)} (the out-of-state rate)`}</Fact>}
            {c.roomBoard && <Fact label="Room and board">{`${usd(c.roomBoard)} on campus`}</Fact>}
            {c.books && <Fact label="Books and supplies">{usd(c.books)}</Fact>}
            {c.total && <Fact label="Total, living on campus">{`About ${usd(c.total)}, including other living costs`}</Fact>}
          </dl>
          <p className="mt-3 text-[13.5px] text-muted">
            {FACTS_SOURCE.year} figures, before any scholarship or aid. For the I-20, {name} will ask you to show funds that cover its own estimate of a year&apos;s costs.
          </p>
        </section>
      )}
      {students && (
        <section aria-labelledby="students-h" className="mt-10">
          <h2 id="students-h" className="font-serif text-[26px]">
            Students and campus
          </h2>
          <dl className="mt-3 rounded-2xl border border-line bg-surface px-5">
            {st?.undergrads && <Fact label="Undergraduates">{`${st.undergrads.toLocaleString("en-US")} (fall 2023)`}</Fact>}
            {st?.international != null && <Fact label="From outside the US">{`${pct(st.international)} of undergraduates`}</Fact>}
            {st?.perTeacher && <Fact label="Students per teacher">{`${st.perTeacher} to 1`}</Fact>}
            {f.campus?.housing && <Fact label="Housing">{f.campus.housingRequired ? "On campus; first-year students are required to live on campus" : "On-campus housing available"}</Fact>}
          </dl>
        </section>
      )}
      {outcomes && (
        <section aria-labelledby="outcomes-h" className="mt-10">
          <h2 id="outcomes-h" className="font-serif text-[26px]">
            Graduation
          </h2>
          <dl className="mt-3 rounded-2xl border border-line bg-surface px-5">
            {o.graduation != null && <Fact label="Graduation rate">{`${pct(o.graduation)} finish within ${o.graduationYears ?? 6} years`}</Fact>}
            {o.retention != null && <Fact label="Return for a second year">{`${pct(o.retention)} of full-time first-year students`}</Fact>}
          </dl>
        </section>
      )}
      {n > 0 && (
        <section aria-labelledby="majors-h" className="mt-10">
          <h2 id="majors-h" className="font-serif text-[26px]">
            Majors
          </h2>
          <p className="mt-3 text-[15px]">{`${name} awarded degrees in ${n} ${n === 1 ? "field" : "fields"} in ${FACTS_SOURCE.year}.`}</p>
          {(["bachelor", "associate"] as const).map((lvl) =>
            f.majors?.[lvl]?.length ? (
              <div key={lvl} className="mt-4">
                <h3 className="text-[15px] font-medium">{lvl === "bachelor" ? "Bachelor's degrees" : "Associate degrees"}</h3>
                <ul className="mt-2 columns-1 gap-6 text-[14.5px] leading-relaxed sm:columns-2">
                  {f.majors[lvl]!.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </section>
      )}
      <p className="mt-4 text-[13.5px] text-muted">
        Figures from {FACTS_SOURCE.name}: {FACTS_SOURCE.year} survey, admissions requirements and test scores from {FACTS_SOURCE.requirementsYear}. They change each year: confirm on {name}&apos;s own pages.
      </p>
    </>
  );
}

export default async function SchoolPage({ params }: P) {
  const s = await get(params);
  if (!s) notFound();
  const path = schoolPath(s);
  const us = s.country === "US";
  const where = place(s);
  const guide = UNIVERSITIES.find((u) => u.name.toLowerCase() === s.name.toLowerCase());
  const regionPath = `/schools/${COUNTRY_SLUG[s.country]}/${s.regionSlug}`;
  const copy = schoolCopy(s, where);
  const facts = schoolFacts(s);
  const answer = [copy.answer, facts ? factsSentence(s.name, facts) : null].filter(Boolean).join(" ");
  const control = controlLabel(s.control);
  // a value the register doesn't hold (a website, an english name) says where it came from
  const borrowed = s.issues.filter((i) => /from (wikidata|the hipo)/i.test(i));

  const faq: [string, string][] = [
    [`How do I apply to ${s.name}?`, copy.how],
    ...(facts ? factsFaq(s.name, facts) : []),
    [`Is ${s.name} officially recognised?`, `${s.name} is listed by the ${registryName(s.registry)}${s.recognition ? `: ${s.recognition}` : ""}.`],
    copy.visaQ,
    ...(s.country === "CN" ? [CHINA_CSC] : []),
    ...(s.country === "FR" ? [FRANCE_EEF] : []),
    [`Can Ivyward apply to ${s.name} for me?`, `Yes. Ivyward's agents find the right ${s.name} application and give you what you need to make your account there, which takes about two minutes. They sign in, fill in every page from your profile, upload your documents and ask for an application fee waiver where one is available. You review and sign before anything is submitted.`],
  ];

  const nearby = (await inRegion(s.country, s.regionSlug))
    .filter((x) => x.id !== s.id && (x.admissions || x.apply || !us))
    .slice(0, 6)
    .map((x) => ({ href: schoolPath(x), title: `How to apply to ${x.name}`, kind: [x.city, regionLabel(x.country, x.region)].filter(Boolean).join(", ") }));

  return (
    <LibraryShell crumbs={[["Schools", "/schools"], [COUNTRY_NAME[s.country], `/schools/${COUNTRY_SLUG[s.country]}`], [regionLabel(s.country, s.region), regionPath], [s.name, path]]}>
      <ArticleJsonLd path={path} title={title(s)} description={answer} updated={s.checked} faq={faq} about={[s.name, `${s.name} admissions`, `universities in ${regionLabel(s.country, s.region)}`]} />
      <Script
        data={{
          "@context": "https://schema.org",
          "@type": "CollegeOrUniversity",
          name: s.name,
          ...(s.aliases.length ? { alternateName: s.aliases } : {}),
          ...(s.website ? { url: s.website } : {}),
          address: { "@type": "PostalAddress", ...(s.city ? { addressLocality: s.city } : {}), addressRegion: s.region, addressCountry: s.country },
          subjectOf: { "@id": `${SITE.url}${path}#article` },
        }}
      />
      <Band tone="wine" trail={[["Schools", "/schools"], [COUNTRY_NAME[s.country], `/schools/${COUNTRY_SLUG[s.country]}`], [regionLabel(s.country, s.region), regionPath]]} title={<>{title(s)}</>} meta={<><p>{s.nameLocal && s.nameLocal !== s.name ? <span lang="zh-Hans">{s.nameLocal}. </span> : null}
          {where}. From the {registryName(s.registry)}, checked on {longDate(s.checked)}</p></>} actions={<><Link className="btn white" href={SIGNUP}>Apply with Ivyward</Link>{s.admissions || s.apply || s.website ? <a className="btn line" href={(s.admissions || s.apply || s.website)!} target="_blank" rel="noopener">Official page</a> : null}</>} />
      <Body aside={<Helper title="Applying here with Ivyward" points={["Checks your course’s own page for rules and dates", "Asks for the fee waiver first, if you qualify", "Drafts the essays, fills in the form, sends it after you sign"]}><Link className="link" href={regionPath}>All schools in {regionLabel(s.country, s.region)}</Link></Helper>}>
        <ShortAnswer>{answer}</ShortAnswer>

        <section aria-labelledby="facts-h" className="mt-10">
          <h2 id="facts-h" className="font-serif text-[26px]">
            At a glance
          </h2>
          <dl className="mt-3 rounded-2xl border border-line bg-surface px-5">
            <Fact label="Location">{where}</Fact>
            {control && <Fact label="Type">{control}</Fact>}
            {s.kind && <Fact label="Category">{s.kind}</Fact>}
            {s.highest && <Fact label="Highest award">{s.highest}</Fact>}
            {s.recognition && <Fact label="Recognition">{s.recognition}</Fact>}
            {s.website && (
              <Fact label="Website">
                <Out href={s.website} />
              </Fact>
            )}
          </dl>
        </section>

        {facts && <FactSections name={s.name} f={facts} />}

        <section aria-labelledby="links-h" className="mt-10">
          <h2 id="links-h" className="font-serif text-[26px]">
            Official links
          </h2>
          <ul className="mt-3 space-y-2.5 text-[15px]">
            {s.admissions && (
              <li>
                Admissions: <Out href={s.admissions} />
              </li>
            )}
            {s.apply && s.apply !== s.admissions && (
              <li>
                Apply: <Out href={s.apply} />
              </li>
            )}
            {s.international && (
              <li>
                International students: <Out href={s.international} />
              </li>
            )}
            {s.aid && (
              <li>
                Financial aid: <Out href={s.aid} />
              </li>
            )}
            {s.netPrice && (
              <li>
                Net price calculator: <Out href={s.netPrice} />
              </li>
            )}
            {!s.admissions && !s.apply && s.website && (
              <li>
                Start from the university&apos;s website: <Out href={s.website} />
              </li>
            )}
          </ul>
        </section>

        <div className="prose-iv mt-10">
          <h2 id="apply">Applying from abroad</h2>
          {copy.apply.map((p) => (
            <p key={p.slice(0, 40)}>{p}</p>
          ))}
          <p>{copy.lead}</p>
          <ul>
            {copy.needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p>
            Our <Link href="/guides/statement-of-purpose-guide">statement of purpose guide</Link> covers the statement most of these ask for
            {us ? (
              <>
                , and the <Link href="/guides/how-to-get-application-fee-waivers">fee waiver guide</Link> has a request template
              </>
            ) : null}
            .
          </p>
          {copy.after && <p>{copy.after}</p>}
          <h2 id="visa">Visa</h2>
          <p>
            {copy.visa} More in our <Link href={copy.guide.href}>{copy.guide.label}</Link>.
          </p>
          {guide && (
            <p>
              We have a detailed guide for this school: <Link href={`/universities/${guide.slug}`}>how to apply to {guide.short}</Link>, with its deadlines and funding.
            </p>
          )}
        </div>

        <Faq items={faq} />
        <ShareRow path={path} title={title(s)} />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          Facts come from the {registryName(s.registry)}
          {borrowed.length ? ` (${borrowed.map((b) => b.replace(/ \(not in [^)]*\)/, "")).join("; ")})` : ""}. Deadlines, fees and requirements differ by programme and change each cycle: confirm on {s.name}&apos;s official pages. Ivyward is not affiliated with {s.name}.
        </p>
      </Body>
      <Related items={nearby} />
      <Cta
        photo="shelf"
        title={`Let Ivyward apply to ${s.name} for you`}
        body={`The agents find the right ${s.name} application and give you what you need to make your account there. They fill in every page, upload your documents and ask for a fee waiver first. You review and sign before anything is submitted.`}
      />
    </LibraryShell>
  );
}
