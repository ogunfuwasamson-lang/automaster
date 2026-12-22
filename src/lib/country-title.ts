import { GUIDES } from "@/content";
import { ORIGINS, inText, type Origin } from "@/content/countries";
import { titleText } from "@/lib/meta-text";

// the search titles of the home-country pages (/study-abroad/kenya). A country's page and the guide on scholarships for
// the same students had the same title, and so did the two Congos (audit, dec 2026): two pages with one title compete
// with each other in search. When the short title is taken, the country page leads with what only it has.
const first = (o: Pick<Origin, "demonym">) => [`Scholarships for ${o.demonym} students (2027)`, `Scholarships for ${o.demonym} students`];

export function countryTitles(o: Origin): string[] {
  const place = inText(o);
  const own = [`Study abroad from ${place}: scholarships and visas`, `Study abroad from ${place} (2027)`, `Study abroad from ${place}`];
  const taken = ORIGINS.some((x) => x.slug !== o.slug && x.demonym === o.demonym) || GUIDES.some((g) => titleText(g.seoTitle ?? g.title, g.title) === titleText(...first(o)));
  return taken ? own : [...first(o), ...own];
}
