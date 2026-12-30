import { AWARD_OFFLINE, offline } from "@/lib/offline";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleJsonLd } from "@/components/seo/json-ld";
import { AlertSignup } from "@/components/growth/alert-signup";
import { ShareRow } from "@/components/growth/share-row";
import { Band, Body, Cta, Helper, LibraryShell, Related, ShortAnswer, longDate } from "@/components/library/library";
import { metaDescription, pageTitle } from "@/lib/meta-text";
import { fundingBySlug, keptSlug, publicFunding } from "@/lib/funding-public";
import { amountText, categoryText, countryName, countrySlug, coverLines, deadlineText, fundingPath, levelText, listText, modeText, requirementLines, summaryLine, titleFor, whoText } from "@/lib/funding-pages";
import { SHARE_IMAGE } from "@/lib/site";
import { SIGNUP } from "@/components/site/bits";
import Link from "next/link";

// one award from the funding catalog that's open to international students (lib/funding-pages). Read on the first
// visit and kept for a day
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ slug: string }> };
const today = () => new Date().toISOString().slice(0, 10);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await fundingBySlug((await params).slug);
  if (!r) return {};
  const lead = (r.description ?? "").split(/(?<=\.)\s/)[0] ?? "";
  const description = metaDescription(`${lead ? `${lead} ` : ""}${summaryLine(r)} Requirements and the official link.`);
  const path = fundingPath(r.slug);
  return { title: pageTitle(titleFor(r, today()), `${r.name}: how to apply`, r.name), description, alternates: { canonical: path }, openGraph: { type: "article", title: titleFor(r, today()), description, url: path, images: SHARE_IMAGE } };
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="prose-iv mt-3">
      {text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <h2 className="font-serif text-[27px] leading-tight">{title}</h2>
      <ul className="prose-iv mt-3">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  );
}

export default async function FundingPage({ params }: P) {
  const { slug } = await params;
  const kept = await keptSlug(slug);
  if (kept) permanentRedirect(fundingPath(kept));
  const r = await fundingBySlug(slug);
  if (!r) notFound();
  const path = fundingPath(r.slug);
  const day = today();
  const hosts = r.host_countries ?? [];
  const official = r.apply_url || r.url || r.source_url;
  const facts: [string, string | null][] = [
    ["Type", categoryText(r.category)],
    ["Offered by", r.sponsor || r.institution],
    ["Study in", hosts.length ? listText(hosts.map(countryName)) : null],
    ["Level", levelText(r.levels)],
    ["Amount", amountText(r)],
    ["Deadline", deadlineText(r, day) ?? "Not stated: check the official page"],
    ["Who can apply", whoText(r.nationalities)],
    ["Opens", r.opens_on ? longDate(r.opens_on) : null],
  ];
  const shown = facts.filter((f): f is [string, string] => !!f[1]);
  const all = await publicFunding();
  const similar = all
    .filter((x) => x.slug !== r.slug && (x.host_countries ?? []).some((h) => hosts.includes(h)) && (!r.levels?.length || (x.levels ?? []).some((l) => r.levels!.includes(l))))
    .sort((a, b) => (a.deadline && a.deadline >= day ? a.deadline : "9999").localeCompare(b.deadline && b.deadline >= day ? b.deadline : "9999"))
    .slice(0, 4)
    .map((x) => ({ href: fundingPath(x.slug), title: x.name, kind: `${categoryText(x.category)}${x.host_countries?.[0] ? `, ${countryName(x.host_countries[0])}` : ""}` }));
  const firstHost = hosts[0];
  const crumbs: [string, string][] = [["Funding", "/funding"], ...(firstHost ? [[countryName(firstHost), `/funding/in/${countrySlug(firstHost)}`] as [string, string]] : [])];
  // many sources repeat the description inside the eligibility text: it's shown once
  const [said, rules] = [r.description?.trim() ?? "", r.eligibility?.trim() ?? ""];
  const eligibility = rules && rules !== said ? rules : null;
  const about = said && !eligibility?.startsWith(said) ? said : null;
  const who = r.sponsor || r.institution || "the funder";
  return (
    <LibraryShell crumbs={[...crumbs, [r.name, path]]}>
      <ArticleJsonLd path={path} title={titleFor(r, day)} description={summaryLine(r)} updated={(r.checked_at ?? day).slice(0, 10)} about={[r.name, `${categoryText(r.category)} for international students`, ...hosts.map((h) => `${countryName(h)} scholarships`)]} />
      <Band tone="ox" trail={crumbs} title={<>{r.name}</>} meta={r.checked_at ? <p>Checked against the official page on {longDate(r.checked_at.slice(0, 10))}</p> : null} actions={<><Link className="btn white" href={SIGNUP}>Apply with Ivyward</Link>{official ? <a className="btn line" href={official} target="_blank" rel="noopener">Official page</a> : null}</>} />
      <Body aside={<Helper title="How Ivyward helps with this one" points={["Checks you against the rules on this page", "Drafts the essays from your own story", "Reminds you before it closes"]} label="Draft my essays"><Link className="link" href="/funding">All funding, by country</Link></Helper>}>
        <ShortAnswer>{summaryLine(r)}</ShortAnswer>
        {offline(official, day) && <p className="mt-6 rounded-2xl border border-line p-4 text-[15px] leading-relaxed">{AWARD_OFFLINE}</p>}

        <dl className="mt-8 grid overflow-hidden rounded-2xl border border-line sm:grid-cols-2">
          {shown.map(([k, v], i) => (
            // an odd last fact spans the row, so no empty box is left beside it
            <div key={k} className={`border-b border-line p-4 sm:[&:nth-child(odd)]:border-r ${i === shown.length - 1 && shown.length % 2 ? "sm:col-span-2 sm:[&:nth-child(odd)]:border-r-0" : ""}`}>
              <dt className="text-[12.5px] text-muted">{k}</dt>
              <dd className="mt-0.5 text-[15px] font-medium leading-snug">{v}</dd>
            </div>
          ))}
        </dl>

        {about && (
          <section className="mt-10">
            <h2 className="font-serif text-[27px] leading-tight">About this {categoryText(r.category).toLowerCase()}</h2>
            <Paragraphs text={about} />
          </section>
        )}
        {eligibility && (
          <section className="mt-10">
            <h2 className="font-serif text-[27px] leading-tight">Who is eligible</h2>
            <Paragraphs text={eligibility} />
          </section>
        )}
        <List title="What it covers" items={coverLines(r.covers)} />
        <List title="Requirements" items={requirementLines(r.requirements)} />
        <List title="Documents to prepare" items={(r.documents ?? []).slice(0, 15)} />

        <section className="mt-10">
          <h2 className="font-serif text-[27px] leading-tight">How to apply</h2>
          <div className="prose-iv mt-3">
            {modeText(r.application_mode) && <p>{modeText(r.application_mode)}</p>}
            {official && (
              <p>
                Official page:{" "}
                <a href={official} target="_blank" rel="noopener" className="break-all">
                  {official.replace(/^https?:\/\//, "")}
                </a>
              </p>
            )}
            {(r.contact_emails ?? []).length > 0 && <p>Questions: {r.contact_emails!.slice(0, 3).join(", ")}</p>}
          </div>
        </section>

        <AlertSignup source={`funding:${r.slug}`} />
        <ShareRow path={path} title={r.name} />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          {r.funding_sources ? `From ${r.funding_sources.name}${r.funding_sources.publisher ? ` (${r.funding_sources.publisher})` : ""}, read on ${r.checked_at ? longDate(r.checked_at.slice(0, 10)) : "the date shown above"}. ` : ""}
          Rules, amounts and dates change every cycle: confirm everything on the official page before you apply. Ivyward is not affiliated with {who}.
        </p>
      </Body>
      <Related items={[...similar, { href: "/funding/deadlines", title: "Funding deadlines for international students, month by month", kind: "Deadlines" }]} />
      <Cta
        photo="red"
        title="Apply with Ivyward"
        body="Ivyward matches you to funding you're eligible for, drafts your essays from your own record and checks every claim, keeps track of each deadline, and applies to the universities an award needs. You review and sign everything."
      />
    </LibraryShell>
  );
}
