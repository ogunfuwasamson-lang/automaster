import type { Metadata } from "next";
import Link from "next/link";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { AlertSignup } from "@/components/growth/alert-signup";
import { Band, Body, Cta, LibraryShell, LinkList, ShortAnswer } from "@/components/library/library";
import { FundingList } from "@/components/library/funding-list";
import { publicFunding } from "@/lib/funding-public";
import { countText, countryName, countrySlug, fundingPath } from "@/lib/funding-pages";

// the funding catalog's front door: every award that says international students can apply, by destination, with the
// next deadlines (lib/funding-pages). Rendered on request (the build can't reach the database); the catalog is kept in
// memory for an hour (lib/funding-public)
export const dynamic = "force-dynamic";

const TITLE = "Scholarships and grants for international students";

export const metadata: Metadata = {
  title: TITLE,
  description: "Scholarships, fellowships, grants and loans open to international students, by country, each with its amount, deadline and a link to the official page.",
  alternates: { canonical: "/funding" },
};

export default async function FundingHub() {
  const all = await publicFunding();
  const today = new Date().toISOString().slice(0, 10);
  const byCountry = new Map<string, number>();
  for (const r of all) for (const h of new Set(r.host_countries ?? [])) byCountry.set(h, (byCountry.get(h) ?? 0) + 1);
  const countries = [...byCountry.entries()].sort((a, b) => b[1] - a[1] || countryName(a[0]).localeCompare(countryName(b[0])));
  const byKind = new Map<string, number>();
  for (const r of all) byKind.set(r.category ?? "other", (byKind.get(r.category ?? "other") ?? 0) + 1);
  const soon = all.filter((r) => r.deadline && r.deadline >= today).sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 25);
  return (
    <LibraryShell crumbs={[["Funding", "/funding"]]}>
      <ItemListJsonLd path="/funding" name={TITLE} items={soon.map((r) => [r.name, fundingPath(r.slug)])} />
      <Band tone="sky" title={<>{TITLE}</>} art="medal" />
      <Body wide>
        {all.length ? (
          <ShortAnswer>
            {all.length.toLocaleString("en")} awards in {byCountry.size} {byCountry.size === 1 ? "country" : "countries"} say international students can apply. Each one was read from its official page, with the
            words each fact came from, and is checked again every quarter.
          </ShortAnswer>
        ) : (
          <ShortAnswer>The funding catalog is being loaded. In the meantime, see the scholarship profiles and their deadlines.</ShortAnswer>
        )}

        {byKind.size > 0 && (
          <p className="small read mt-5">
            {[...byKind.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => countText(k, n))
              .join(", ")}
          </p>
        )}

        {countries.length > 0 && (
          <section className="mt-10">
            <h2 className="font-serif text-[27px] leading-tight">By where you&apos;d study</h2>
            <LinkList items={countries.map(([c, n]) => ({ href: `/funding/in/${countrySlug(c)}`, label: countryName(c), note: n.toLocaleString("en") }))} />
          </section>
        )}

        {soon.length > 0 && (
          <section className="mt-12">
            <div className="headline">
              <h2 className="font-serif text-[27px] leading-tight">Closing soonest</h2>
              <Link href="/funding/deadlines" className="link">
                Every deadline, by month
              </Link>
            </div>
            <FundingList rows={soon} today={today} />
          </section>
        )}

        <AlertSignup source="funding" />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          Only awards whose official page says international students can apply are listed here. Rules, amounts and dates change every cycle: confirm everything on the official page before you apply. See also the{" "}
          <Link href="/scholarships" className="underline decoration-current/30 underline-offset-4">
            profiles of the best-known scholarships
          </Link>
          .
        </p>
      </Body>
      <Cta
        photo="red"
        title="Let Ivyward find the funding you can win"
        body="Ivyward matches you to awards you're eligible for, drafts your essays from your own record and checks every claim, and keeps track of every deadline. You review and sign everything."
      />
    </LibraryShell>
  );
}
