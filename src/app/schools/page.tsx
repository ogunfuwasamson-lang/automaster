import type { Metadata } from "next";
import Link from "next/link";
import { Band, Body, Cta, LibraryShell } from "@/components/library/library";
import { UNIVERSITIES } from "@/content/universities";
import { COUNTRIES, COUNTRY_NAME, COUNTRY_SLUG, REGION_WORD, regions, type Country } from "@/lib/directory";

// rendered on request (the list comes from the database, which the build can't reach), cached in memory a day
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "University directory: how to apply to every school",
  description: "Every degree-granting university and college in the US, UK, Canada, Australia, France and China, from the official registers, with how to apply.",
  alternates: { canonical: "/schools" },
};

const SOURCE: Record<Country, string> = {
  US: "from the U.S. Department of Education's IPEDS",
  GB: "from the OfS, SFC, Medr and DfENI registers",
  CA: "from IRCC's list of designated learning institutions",
  AU: "from the CRICOS register of the Department of Education",
  FR: "from the Ministry of Higher Education and Research's list",
  CN: "from the Ministry of Education's national list",
};

export default async function Schools() {
  const lists = await Promise.all(COUNTRIES.map(async (c) => ({ c, n: (await regions(c)).reduce((n, r) => n + r.count, 0) })));
  return (
    <LibraryShell crumbs={[["Schools", "/schools"]]}>
      <Band tone="wine" title="Every school, and how to apply." art="key">
        <p>Degree-granting universities and colleges from the official registers, each with its admissions and application links and what applying from abroad involves.</p>
      </Band>
      <Body wide>
        <div className="reads pair">
          {lists
            .filter((x) => x.n)
            .map(({ c, n }) => (
              <Link key={c} href={`/schools/${COUNTRY_SLUG[c]}`}>
                <h2>{COUNTRY_NAME[c]}</h2>
                <p>
                  {n.toLocaleString("en")} schools. By {REGION_WORD[c]}, {SOURCE[c]}
                </p>
              </Link>
            ))}
        </div>
        <p className="read mt-10">
          Looking for deadlines and funding at a specific top university? We have detailed guides for {UNIVERSITIES.length} of them: <Link href="/universities" className="text-brand underline decoration-current/30 underline-offset-4">how to apply, school by school</Link>.
        </p>
      </Body>
      <Cta photo="shelf" title="Let the agents apply for you" body="Ivyward's agents handle every application form: accounts, forms, uploads, fee waivers and follow-ups. You review and sign each application." />
    </LibraryShell>
  );
}
