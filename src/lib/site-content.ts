// what the public pages show from the library: the scholarship calendar, the guide for each home country and the eight
// destinations. server side: the pages pass the small lists on to the browser
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { CAMPUS_PHOTOS } from "@/content/campus-photos";
import { UNIVERSITIES } from "@/content/universities";
import { CALENDAR } from "@/content/scholarship-calendar";
import type { Award } from "@/components/site/home-live";
import type { ClosingRow, SchoolRow } from "@/components/site/lists-live";
import { destinationFor } from "@/lib/destinations";
import { nextDeadline, publishable, type PublicProgramme } from "@/lib/programme-pages";
import { calendarMonths, dayText, grouped, shiftDay, windowBars, type Trip } from "@/lib/site-tools";

export const today = () => new Date().toISOString().slice(0, 10);

export function awardCalendar(day = today()): { months: string[]; now: number; awards: Award[] } {
  // Gates Cambridge has a second, earlier round for US citizens: the visitors here are in the other one
  const when = new Map(CALENDAR.filter((c) => !/US round/.test(c.name)).map((c) => [c.href.split("/").pop(), c.next ? `${c.when}. ${c.next}` : c.when]));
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

// the universities with a page of their own; the ones with a photo first
export function schoolRows(country?: string): SchoolRow[] {
  return UNIVERSITIES.filter((u) => !country || u.country === country)
    .map((u) => ({ slug: u.slug, name: u.name, short: u.short, city: u.city, country: u.country, fee: feeText(u.fees?.fee), photo: CAMPUS_PHOTOS[u.slug]?.photo ?? null }))
    .sort((a, b) => Number(!!b.photo) - Number(!!a.photo));
}

// "$105 for most programmes" -> "$105 to apply"; a sentence with no amount at the front is left out
export function feeText(fee: string | undefined): string | null {
  if (!fee) return null;
  if (/^(no|free|none)\b/i.test(fee)) return "No application fee";
  const amount = fee.match(/^(?:about |around )?((?:US|CA|A)?[$£€]|CHF |EUR |GBP )\s?(\d[\d,]*(?:\.\d+)?)/i);
  return amount ? `${amount[1]}${amount[2]} to apply` : null;
}

const LEVEL: Record<string, string> = { undergraduate: "Bachelor’s", masters: "Master’s", phd: "PhD" };

// the programmes whose date is next, a week or more away so there's time to apply: at most three from one school, so
// one big university doesn't fill the list
export function closingNext(all: PublicProgramme[], day: string, max = 120): ClosingRow[] {
  const from = shiftDay(day, 7);
  const per = new Map<string, number>();
  return all
    .flatMap((p) => {
      const date = nextDeadline(p, day);
      return date && date >= from && p.url && publishable(p) ? [{ p, date }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.p.name.localeCompare(b.p.name))
    .filter(({ p }) => {
      const n = (per.get(p.school) ?? 0) + 1;
      per.set(p.school, n);
      return n <= 3;
    })
    .slice(0, max)
    .map(({ p, date }) => ({ id: p.id, name: p.name, school: p.school, country: p.country ?? "", level: LEVEL[p.level ?? ""] ?? p.degree, closes: dayText(date), soon: date < shiftDay(day, 45), url: p.url! }));
}

// ---------- one scholarship's page ----------

const AWARD_CAMPUS: Record<string, string> = { "United Kingdom": "oxford", "United States": "stanford", Canada: "university-of-toronto", Germany: "tum" };

// the photo beside a scholarship's name: a campus in the country it's for (with its credit), or a student
export function awardPhoto(slug: string, country: string): { photo: string; credit: string | null } {
  const campus = slug === "gates-cambridge" ? "cambridge" : AWARD_CAMPUS[country];
  if (campus && CAMPUS_PHOTOS[campus]) return { photo: CAMPUS_PHOTOS[campus].photo, credit: campus };
  return { photo: country === "France" ? "p-fr" : "red", credit: null };
}

// open now, or the month its next usual window starts
export function awardStatus(slug: string, day = today()): { open: boolean; text: string; tone: "ok" | "wait" } {
  const { bars } = awardCalendar(day).awards.find((a) => a.slug === slug) ?? { bars: [] };
  if (bars.some((b) => b.now)) return { open: true, text: "Usually open now", tone: "ok" };
  if (!bars.length) return { open: false, text: "See the official page for dates", tone: "wait" };
  const month = (Number(day.slice(5, 7)) - 1 + Math.floor(bars[0].from)) % 12;
  return { open: false, text: `Usually opens in ${new Date(Date.UTC(2026, month, 15)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" })}`, tone: "wait" };
}
