import type { Metadata } from "next";
import { pageTitle } from "@/lib/meta-text";
import { notFound } from "next/navigation";
import { Band, Body, Cta, LibraryShell, LinkList } from "@/components/library/library";
import { COUNTRY_IN, COUNTRY_NAME, COUNTRY_SLUG, REGION_WORD, SLUG_COUNTRY, regionLabel, regions } from "@/lib/directory";

export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type P = { params: Promise<{ country: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = SLUG_COUNTRY[(await params).country];
  if (!c) return {};
  return {
    title: pageTitle(`Universities in ${COUNTRY_IN[c]} by ${REGION_WORD[c]}`, `Universities in ${COUNTRY_IN[c]}`),
    description: `Every degree-granting university and college in ${COUNTRY_IN[c]} from the official register, with official links and how international students apply.`,
    alternates: { canonical: `/schools/${COUNTRY_SLUG[c]}` },
  };
}

export default async function CountryPage({ params }: P) {
  const c = SLUG_COUNTRY[(await params).country];
  if (!c) notFound();
  const list = await regions(c);
  const total = list.reduce((n, r) => n + r.count, 0);
  const path = `/schools/${COUNTRY_SLUG[c]}`;
  return (
    <LibraryShell crumbs={[["Schools", "/schools"], [COUNTRY_NAME[c], path]]}>
      <Band tone="wine" trail={[["Schools", "/schools"]]} title={<>Universities in {COUNTRY_IN[c]}</>}>
        <p>{total.toLocaleString("en")} degree-granting schools, by {REGION_WORD[c]}. Pick one to see its schools and how to apply to each.</p>
      </Band>
      <Body wide>
        <LinkList items={list.map((r) => ({ href: `${path}/${r.slug}`, label: regionLabel(c, r.region), note: r.count }))} />
      </Body>
      <Cta photo="shelf" title="Applying to several schools?" body="Ivyward's agents handle every application form: accounts, forms, uploads, fee waivers and follow-ups. You review and sign each application." />
    </LibraryShell>
  );
}
