import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Band, Body, Cta, LibraryShell, LinkList } from "@/components/library/library";
import { COUNTRY_NAME, COUNTRY_SLUG, SLUG_COUNTRY, controlLabel, inRegion, regionLabel, schoolPath, type DirSchool } from "@/lib/directory";
import { metaDescription, pageTitle } from "@/lib/meta-text";
import { placeOf } from "@/lib/directory-copy";

export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ country: string; region: string }> };

async function get(params: P["params"]) {
  const { country, region } = await params;
  const c = SLUG_COUNTRY[country];
  if (!c) return null;
  const list = await inRegion(c, region);
  return list.length ? { c, list, label: regionLabel(c, list[0].region), region } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await get(params);
  if (!r) return {};
  return {
    title: pageTitle(`Universities in ${r.label}: how to apply as an international student`, `Universities in ${r.label}: how to apply`, `Universities in ${r.label}`),
    description: metaDescription(`All ${r.list.length} degree-granting universities and colleges in ${r.label}, ${COUNTRY_NAME[r.c]}, from the official register, with admissions and application links.`),
    alternates: { canonical: `/schools/${COUNTRY_SLUG[r.c]}/${r.region}` },
  };
}

// the groups a reader scans by: research universities first
function group(s: DirSchool) {
  if (s.country === "GB") return /university/i.test(s.name) ? "Universities" : "Colleges and other providers";
  if (s.country === "CA") return /universit/i.test(s.name) || s.kind?.includes("graduate programs: yes") ? "Universities and institutions with graduate programmes" : "Colleges, CEGEPs and polytechnics";
  if (s.country === "AU") return /universit/i.test(s.name) ? "Universities" : "Other higher education providers";
  if (s.country === "FR") return /^University/.test(s.kind ?? "") ? "Universities" : /^Grand établissement/.test(s.kind ?? "") ? "Grands établissements" : "Écoles and other institutions";
  if (s.country === "CN") return /University/i.test(s.name) || /大学/.test(s.nameLocal ?? "") ? "Universities" : "Colleges and institutes";
  if (s.highest === "Doctor's degree") return "Universities awarding doctorates";
  if (s.highest === "Master's degree" || s.highest === "Post-master's certificate") return "Universities and colleges awarding master's degrees";
  return "Colleges awarding bachelor's degrees";
}

export default async function RegionPage({ params }: P) {
  const r = await get(params);
  if (!r) notFound();
  const path = `/schools/${COUNTRY_SLUG[r.c]}/${r.region}`;
  const groups = [...new Set(r.list.map(group))].sort();
  return (
    <LibraryShell crumbs={[["Schools", "/schools"], [COUNTRY_NAME[r.c], `/schools/${COUNTRY_SLUG[r.c]}`], [r.label, path]]}>
      <ItemListJsonLd path={path} name={`Universities in ${r.label}`} items={r.list.map((s) => [s.name, schoolPath(s)])} />
      <Band tone="wine" trail={[["Schools", "/schools"], [COUNTRY_NAME[r.c], `/schools/${COUNTRY_SLUG[r.c]}`]]} title={<>Universities in {r.label}</>}>
        <p>{r.list.length} degree-granting {r.list.length === 1 ? "school" : "schools"} in {r.label}, from the official register. Each page has the school&apos;s admissions and application links and how applying from abroad works there.</p>
      </Band>
      <Body wide>
        <div className="space-y-14">
          {groups.map((g) => (
            <section key={g} aria-labelledby={`g-${g}`}>
              <h2 id={`g-${g}`}>
                {g}
              </h2>
              <LinkList
                small
                items={r.list
                  .filter((s) => group(s) === g)
                  .map((s) => ({
                    href: schoolPath(s),
                    label: (
                      <>
                        {s.name}
                        {s.nameLocal && s.nameLocal !== s.name ? <i lang="zh-Hans">{s.nameLocal}</i> : null}
                      </>
                    ),
                    note: [placeOf(s.city), controlLabel(s.control)?.split(",")[0]].filter(Boolean).join(", "),
                  }))}
              />
            </section>
          ))}
        </div>
      </Body>
      <Cta photo="shelf" title={`Applying to schools in ${r.label}?`} body="Ivyward's agents handle every application form: accounts, forms, uploads, fee waivers and follow-ups. You review and sign each application." />
    </LibraryShell>
  );
}
