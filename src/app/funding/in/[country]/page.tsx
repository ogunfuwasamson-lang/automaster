import type { Metadata } from "next";
import { pageTitle } from "@/lib/meta-text";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { AlertSignup } from "@/components/growth/alert-signup";
import { Crumbs, Cta, LibraryShell, ShortAnswer } from "@/components/library/library";
import { FundingList } from "@/components/library/funding-list";
import { publicFunding } from "@/lib/funding-public";
import { countryName, countrySlug, fundingPath, levelText, type PublicFunding } from "@/lib/funding-pages";

// every award in one destination country that international students can apply for, by level, soonest deadline
// first. Read on the first visit and kept for a day
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ country: string }> };

async function countryOf(slug: string): Promise<{ code: string; rows: PublicFunding[] } | null> {
  const all = await publicFunding();
  const code = [...new Set(all.flatMap((r) => r.host_countries ?? []))].find((c) => countrySlug(c) === slug);
  return code ? { code, rows: all.filter((r) => (r.host_countries ?? []).includes(code)) } : null;
}

const title = (name: string) => `Scholarships in ${name} for international students`;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await countryOf((await params).country);
  if (!c) return {};
  const name = countryName(c.code);
  return {
    title: pageTitle(title(name), `Scholarships in ${name} for international students`, `Scholarships in ${name}`),
    description: `${c.rows.length.toLocaleString("en")} scholarships, grants and loans in ${name} that international students can apply for, each checked against its official page, with amounts and deadlines.`,
    alternates: { canonical: `/funding/in/${countrySlug(c.code)}` },
  };
}

const LEVELS = ["bachelor", "master", "phd", "postdoc", "vocational", "school"];

export default async function CountryFunding({ params }: P) {
  const c = await countryOf((await params).country);
  if (!c) notFound();
  const name = countryName(c.code);
  const path = `/funding/in/${countrySlug(c.code)}`;
  const today = new Date().toISOString().slice(0, 10);
  // soonest open deadline first, then the ones with no date, then the passed ones
  const rank = (r: PublicFunding) => (r.deadline && r.deadline >= today ? `0${r.deadline}` : r.deadline ? `2${r.deadline}` : "1");
  const sorted = [...c.rows].sort((a, b) => rank(a).localeCompare(rank(b)) || a.name.localeCompare(b.name));
  // each award once: under its level when it names one, else with the awards for several levels
  const known = (r: PublicFunding) => [...new Set((r.levels ?? []).filter((l) => LEVELS.includes(l)))];
  const groups = [
    ...LEVELS.map((l) => ({ id: l, title: levelText([l])!, rows: sorted.filter((r) => known(r).length === 1 && known(r)[0] === l) })),
    { id: "several", title: "Several levels", rows: sorted.filter((r) => known(r).length > 1) },
    { id: "any", title: "Level not stated", rows: sorted.filter((r) => known(r).length === 0) },
  ].filter((g) => g.rows.length);
  return (
    <LibraryShell crumbs={[["Funding", "/funding"], [name, path]]}>
      <ItemListJsonLd path={path} name={title(name)} items={sorted.slice(0, 50).map((r) => [r.name, fundingPath(r.slug)])} />
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:pt-14">
        <Crumbs items={[["Funding", "/funding"], [name, path]]} />
        <h1 className="mt-5 text-[38px] leading-[1.06] sm:text-[52px]">{title(name)}</h1>
        <ShortAnswer>
          {c.rows.length.toLocaleString("en")} {c.rows.length === 1 ? "award" : "awards"} for study in {name} say international students can apply. Each was read from its official page; the soonest deadlines
          come first.
        </ShortAnswer>
        {groups.length > 1 && (
          <nav className="mt-6 flex flex-wrap gap-2 text-[14px]" aria-label="Levels">
            {groups.map((g) => (
              <a key={g.id} href={`#${g.id}`} className="rounded-full border border-line px-3 py-1 hover:border-foreground/30">
                {g.title} ({g.rows.length})
              </a>
            ))}
          </nav>
        )}
        {groups.map((g) => (
          <section key={g.id} id={g.id} className="mt-10 scroll-mt-20">
            <h2 className="font-serif text-[27px] leading-tight">{g.title}</h2>
            <FundingList rows={g.rows} today={today} showCountry={false} />
          </section>
        ))}
        <Cta
          title={`Apply for funding in ${name} with Ivyward`}
          body="Ivyward matches you to awards you're eligible for, drafts your essays from your own record and checks every claim, keeps track of every deadline, and applies to the universities an award needs."
        />
        <AlertSignup source={`funding:${c.code}`} />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          Rules, amounts and dates change every cycle: confirm everything on the official page before you apply.{" "}
          <Link href="/funding" className="underline decoration-current/30 underline-offset-4">
            Funding in other countries
          </Link>
          .
        </p>
      </div>
    </LibraryShell>
  );
}
