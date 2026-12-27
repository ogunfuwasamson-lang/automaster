// what the public pages show from the library: the scholarship calendar, the guide for each home country and the eight
// destinations. server side: the pages pass the small lists on to the browser
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { CALENDAR } from "@/content/scholarship-calendar";
import type { Award } from "@/components/site/home-live";
import { destinationFor } from "@/lib/destinations";
import { calendarMonths, grouped, windowBars, type Trip } from "@/lib/site-tools";

export const today = () => new Date().toISOString().slice(0, 10);

export function awardCalendar(day = today()): { months: string[]; now: number; awards: Award[] } {
  const when = new Map(CALENDAR.map((c) => [c.href.split("/").pop(), c.next ? `${c.when}. ${c.next}` : c.when]));
  return {
    ...calendarMonths(day),
    awards: SCHOLARSHIPS.map((s) => ({ slug: s.slug, name: s.name.replace(/ \((.*?)\)$/, ""), country: s.country, levels: [...s.levels], when: when.get(s.slug) ?? s.deadline, bars: windowBars(s.slug, day) })),
  };
}

// the scholarship guide written for each home country
const HOME_GUIDES: [string, string][] = [
  ["Bangladesh", "scholarships-for-bangladeshi-students"],
  ["Cameroon", "scholarships-for-cameroonian-students"],
  ["Egypt", "scholarships-for-jordanian-and-arab-students"],
  ["Ethiopia", "scholarships-for-ethiopian-students"],
  ["Ghana", "scholarships-for-ghanaian-students"],
  ["India", "scholarships-for-indian-students"],
  ["Indonesia", "scholarships-for-indonesian-students"],
  ["Iraq", "scholarships-for-jordanian-and-arab-students"],
  ["Jordan", "scholarships-for-jordanian-and-arab-students"],
  ["Kenya", "scholarships-for-kenyan-students"],
  ["Morocco", "scholarships-for-moroccan-students"],
  ["Nepal", "scholarships-for-nepali-students"],
  ["Nigeria", "fully-funded-masters-scholarships-for-nigerians"],
  ["Pakistan", "scholarships-for-pakistani-students"],
  ["Somalia", "scholarships-for-somali-students"],
  ["Sri Lanka", "scholarships-for-sri-lankan-students"],
  ["Vietnam", "scholarships-for-vietnamese-students"],
  ["Latin America", "scholarships-for-latin-american-students"],
  ["The Caribbean", "scholarships-for-caribbean-students"],
  ["Another country", "fully-funded-scholarships-2027"],
];

export function homeGuides(): { name: string; href: string; title: string }[] {
  return HOME_GUIDES.flatMap(([name, slug]) => {
    const g = GUIDES.find((x) => x.slug === slug);
    return g ? [{ name, href: `/guides/${slug}`, title: g.title.split(":")[0].replace(" to study abroad", "") }] : [];
  });
}

const SIGN: Record<string, string> = { GBP: "£", USD: "$", CAD: "CA$", EUR: "€", AUD: "A$" };
export const moneyText = (amount: number, currency: string) => `${SIGN[currency] ?? `${currency} `}${grouped(amount)}`;

// the eight destinations the guides and the visa plan cover
export const PLACES: { name: string; city: string; air: string; guide: string }[] = [
  { name: "United Kingdom", city: "London", air: "LHR", guide: "apply-for-masters-in-the-uk" },
  { name: "United States", city: "New York", air: "JFK", guide: "apply-to-us-universities-as-an-international-student" },
  { name: "Canada", city: "Toronto", air: "YYZ", guide: "apply-for-masters-in-canada" },
  { name: "Germany", city: "Munich", air: "MUC", guide: "study-in-germany-tuition-free" },
  { name: "Australia", city: "Sydney", air: "SYD", guide: "study-in-australia" },
  { name: "France", city: "Paris", air: "CDG", guide: "study-in-france" },
  { name: "Ireland", city: "Dublin", air: "DUB", guide: "study-in-ireland" },
  { name: "Netherlands", city: "Amsterdam", air: "AMS", guide: "study-in-the-netherlands" },
];

export function trips(): Trip[] {
  return PLACES.map((p) => {
    const d = destinationFor(p.name);
    return { name: p.name, city: p.city, air: p.air, visaDoc: d.visaDoc, visaUrl: d.visaUrl, living: d.living ? moneyText(d.living.amount, d.living.currency) : null, wait: d.visaWeeks.wait, processing: d.visaWeeks.processing };
  });
}
