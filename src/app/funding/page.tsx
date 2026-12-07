import type { Metadata } from "next";
import Link from "next/link";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { AlertSignup } from "@/components/growth/alert-signup";
import { Crumbs, Cta, LibraryShell, ShortAnswer } from "@/components/library/library";
import { FundingList } from "@/components/library/funding-list";
import { publicFunding } from "@/lib/funding-public";
import { countText, countryName, countrySlug, fundingPath } from "@/lib/funding-pages";

// the funding catalog's front door: every award that says international students can apply, by destination, with the
// next deadlines (lib/funding-pages). Rendered on request (the build can't reach the database); the catalog is kept in
// memory for an hour (lib/funding-public)
export const dynamic = "force-dynamic";

const TITLE = "Scholarships and funding open to international students";

export const metadata: Metadata = {
  title: TITLE,
  description: "Scholarships, fellowships, grants and loans that international students can apply for, by country, each checked against its official page, with amounts, deadlines and requirements.",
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
      <div className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:pt-14">
        <Crumbs items={[["Funding", "/funding"]]} />
        <h1 className="mt-5 text-[38px] leading-[1.06] sm:text-[52px]">{TITLE}</h1>
        {all.length ? (
          <ShortAnswer>
            {all.length.toLocaleString("en")} awards in {byCountry.size} {byCountry.size === 1 ? "country" : "countries"} say international students can apply. Each one was read from its official page, with the
            words each fact came from, and is checked again every quarter.
          </ShortAnswer>
        ) : (
          <ShortAnswer>The funding catalog is being loaded. In the meantime, see the scholarship profiles and their deadlines.</ShortAnswer>
        )}

        {byKind.size > 0 && (
          <p className="mt-6 text-[14.5px] text-muted">
            {[...byKind.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => countText(k, n))
              .join(" · ")}
          </p>
        )}

        {countries.length > 0 && (
          <section className="mt-10">
            <h2 className="font-serif text-[27px] leading-tight">By where you&apos;d study</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-3">
              {countries.map(([c, n]) => (
                <li key={c}>
                  <Link href={`/funding/in/${countrySlug(c)}`} className="flex items-baseline justify-between gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-foreground/30">
                    <span className="font-medium">{countryName(c)}</span>
                    <span className="text-[13px] text-muted">{n.toLocaleString("en")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {soon.length > 0 && (
          <section className="mt-12">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-serif text-[27px] leading-tight">Closing soonest</h2>
              <Link href="/funding/deadlines" className="text-[14px] text-brand underline decoration-current/30 underline-offset-4">
                Every deadline, by month
              </Link>
            </div>
            <FundingList rows={soon} today={today} />
          </section>
        )}

        <Cta
          title="Let Ivyward find the funding you can win"
          body="Ivyward matches you to awards you're eligible for, drafts your essays from your own record and checks every claim, and keeps track of every deadline. You review and sign everything."
        />
        <AlertSignup source="funding" />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">
          Only awards whose official page says international students can apply are listed here. Rules, amounts and dates change every cycle: confirm everything on the official page before you apply. See also the{" "}
          <Link href="/scholarships" className="underline decoration-current/30 underline-offset-4">
            profiles of the best-known scholarships
          </Link>
          .
        </p>
      </div>
    </LibraryShell>
  );
}
