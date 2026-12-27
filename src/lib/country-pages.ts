// the eight study destinations with a page of their own (/countries/<slug>): the photo, the guide, the scholarships and
// what a graduate can do afterwards. the money, visa times and work rules come from lib/destinations
import { PLACES } from "@/lib/site-content";

export type CountryPage = { slug: string; name: string; city: string; photo: string; guide: string; visaGuide: string | null; awards: string[]; stay: string; programmes: string | null };

const MORE: Record<string, Omit<CountryPage, "name" | "city" | "guide">> = {
  "United Kingdom": { slug: "united-kingdom", photo: "c-cambridge", visaGuide: "uk-student-visa-after-admission", awards: ["chevening", "commonwealth-masters", "gates-cambridge", "clarendon", "rhodes"], stay: "Stay 18 months after a master’s", programmes: "/programmes/uk" },
  "United States": { slug: "united-states", photo: "c-stanford", visaGuide: "us-f1-student-visa-after-admission", awards: ["fulbright-foreign-student", "knight-hennessy", "mastercard-foundation"], stay: "Work 1 year after, 3 for science and tech", programmes: "/programmes/usa" },
  Canada: { slug: "canada", photo: "c-university-of-toronto", visaGuide: "canada-study-permit-after-admission", awards: ["mastercard-foundation", "lester-b-pearson"], stay: "Work up to 3 years after", programmes: "/programmes/canada" },
  Germany: { slug: "germany", photo: "c-tum", visaGuide: null, awards: ["daad", "erasmus-mundus"], stay: "18 months to find a job", programmes: "/programmes/europe" },
  Australia: { slug: "australia", photo: "p-au", visaGuide: null, awards: ["joint-japan-world-bank"], stay: "Work visa after your degree", programmes: "/programmes/australia-new-zealand" },
  France: { slug: "france", photo: "p-fr", visaGuide: null, awards: ["eiffel-excellence", "erasmus-mundus"], stay: "Permit to look for work", programmes: "/programmes/europe" },
  Ireland: { slug: "ireland", photo: "p-ie", visaGuide: null, awards: ["erasmus-mundus"], stay: "Stay and work after your degree", programmes: "/programmes/europe" },
  Netherlands: { slug: "netherlands", photo: "p-nl", visaGuide: null, awards: ["erasmus-mundus"], stay: "A year to look for work", programmes: "/programmes/europe" },
};

export const COUNTRY_PAGES: CountryPage[] = PLACES.map((p) => ({ name: p.name, city: p.city, guide: p.guide, ...MORE[p.name] }));
export const countryPage = (slug: string) => COUNTRY_PAGES.find((c) => c.slug === slug) ?? null;
