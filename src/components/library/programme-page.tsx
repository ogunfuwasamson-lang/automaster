import Link from "next/link";
import { Band, Body, Cta, Faq, LibraryShell, Related, ShortAnswer } from "@/components/library/library";
import { ShowAll } from "@/components/library/show-all";
import { Script } from "@/components/seo/json-ld";
import { SITE } from "@/lib/site";
import { offline } from "@/lib/offline";
import { nextDeadline, programmeColumns, shortDate, shortDegree, sourceText, type PublicProgramme } from "@/lib/programme-pages";

// a page lists at most this many rows (Australia alone has thousands of checked programmes); the rest are one search away
const SHOWN = 300;

// the table: one row per programme, linked to the school's own page. "—" where the agents found nothing clear; a column
// that would be "—" all the way down is left out
export function ProgrammeTable({ rows, today, showDate }: { rows: PublicProgramme[]; today: string; showDate?: (p: PublicProgramme) => string | null }) {
  const cols = programmeColumns(rows, (p) => (showDate ? showDate(p) : nextDeadline(p, today)));
  return (
    <>
      {rows.some((p) => offline(p.url, today)) && <p className="mb-4 text-[14px] text-muted">Courses without a link are on the DAAD&apos;s website, which has been offline since a cyberattack on 17 December. For now, look for them on the university&apos;s own website.</p>}
      <ShowAll total={rows.length} noun="programmes">
        <div className="grid-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Programme</th>
                {cols.map(({ name }) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.url && !offline(p.url, today) ? (
                      <a href={p.url} target="_blank" rel="noopener">
                        {p.name}
                      </a>
                    ) : (
                      <b>{p.name}</b>
                    )}
                    <small>
                      {p.school}
                      {p.country ? `, ${p.country}` : ""}
                    </small>
                    <small>{shortDegree(p.degree, p.name)}</small>
                  </td>
                  {cols.map(({ name, of, num }) => (
                    <td key={name} data-label={name} className={num ? "num" : undefined}>
                      {of(p) ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ShowAll>
    </>
  );
}

export function ProgrammePage(props: {
  path: string;
  crumbs: [string, string][];
  h1: string;
  answer: string;
  rows: PublicProgramme[];
  today: string;
  checked: string | null;
  faq: [string, string][];
  related: { href: string; title: string; kind: string }[];
  match: { level?: string; fields?: string; regions?: string };
  showDate?: (p: PublicProgramme) => string | null;
  description: string;
  children?: React.ReactNode;
}) {
  const url = `${SITE.url}${props.path}`;
  const q = new URLSearchParams(Object.entries(props.match).filter(([, v]) => !!v) as [string, string][]);
  const graph = [
    {
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      url,
      name: props.h1,
      description: props.description,
      inLanguage: "en",
      dateModified: props.checked ?? props.today,
      isPartOf: { "@id": `${SITE.url}/#site` },
      publisher: { "@id": `${SITE.url}/#org` },
    },
    {
      "@type": "ItemList",
      "@id": `${url}#list`,
      name: props.h1,
      numberOfItems: props.rows.length,
      itemListElement: props.rows.slice(0, 100).map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "EducationalOccupationalProgram",
          name: p.name,
          ...(p.url ? { url: p.url } : {}),
          provider: { "@type": "CollegeOrUniversity", name: p.school, ...(p.country ? { address: { "@type": "PostalAddress", addressCountry: p.country } } : {}) },
          ...(nextDeadline(p, props.today) ? { applicationDeadline: nextDeadline(p, props.today) } : {}),
          ...(p.tuition ? { offers: { "@type": "Offer", category: "Tuition", price: p.tuition, priceCurrency: "USD" } } : {}),
        },
      })),
    },
    ...(props.faq.length ? [{ "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: props.faq.map(([q2, a]) => ({ "@type": "Question", name: q2, acceptedAnswer: { "@type": "Answer", text: a } })) }] : []),
  ];
  return (
    <LibraryShell crumbs={props.crumbs}>
      <Script data={{ "@context": "https://schema.org", "@graph": graph }} />
      <Band
        tone="wine"
        trail={props.crumbs.slice(0, -1)}
        title={props.h1}
        meta={
          <p>
            {props.rows.length} programmes{props.checked ? `. Last checked ${shortDate(props.checked)}` : ""}. From {sourceText(props.rows)}, read by Ivyward&apos;s agents.
          </p>
        }
      />
      <Body wide>
        <div className="read"><ShortAnswer>{props.answer}</ShortAnswer></div>
        <ProgrammeTable rows={props.rows.slice(0, SHOWN)} today={props.today} showDate={props.showDate} />
        {props.rows.length > SHOWN && (
          <p className="mt-3 max-w-3xl text-[14px] leading-relaxed">
            Showing the first {SHOWN} of {props.rows.length}, soonest deadline first. Use <Link href={`/match${q.size ? `?${q}` : ""}`}>Find my matches</Link> to search all of them.
          </p>
        )}
        <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-muted">
          Tuition is one year&apos;s, in US dollars: where a school publishes the whole programme&apos;s fee, it&apos;s shared over the years. Deadlines, fees and rules change every cycle. Each programme links to its official page: confirm there before you apply. &ldquo;—&rdquo; means the official pages didn&apos;t say clearly. Funding is how realistic full funding looked for an international student, not a promise.
        </p>
        {props.children}
        <div className="read">
          <Faq items={props.faq} />
        </div>
      </Body>
      <Related items={props.related} />
      <Cta photo="map" at="20% 40%" title="See which of these fit you" body="Tell Ivyward your level, field and where you want to study. It ranks programmes like these for you, finds scholarships you qualify for, writes your essays and fills in the application forms. You sign before anything goes." href={`/match${q.size ? `?${q}` : ""}`} label="Find my matches" />
    </LibraryShell>
  );
}

export function PageLinks({ title, links }: { title: string; links: { href: string; label: string; count?: number }[] }) {
  if (!links.length) return null;
  return (
    <section className={title ? "mt-12" : "mt-3"}>
      {title ? <h2>{title}</h2> : null}
      <ul className="chips">
        {links.map((l) => (
          <li key={l.href}>
            <Link className="chip" href={l.href}>
              {l.label}
              {l.count != null ? <small>{l.count.toLocaleString("en")}</small> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
