import { metaDescription, nameForms } from "@/lib/meta-text";

// what search results show for the French and Spanish scholarship pages (components/library/local-pages). pure, so it's
// tested
export type SeoLang = "fr" | "es";

const WORDS: Record<SeoLang, { seo: (n: string) => string; seoShort: (n: string) => string; one: string; desc: string }> = {
  fr: { seo: (n: string) => `${n} : conditions et candidature`, seoShort: (n: string) => `${n} : comment postuler`, one: "Bourse", desc: "Qui peut postuler, ce que la bourse finance, la date limite habituelle et la procédure." },
  es: { seo: (n: string) => `${n}: requisitos y cómo postular`, seoShort: (n: string) => `${n}: cómo postular`, one: "Beca", desc: "Quién puede postular, qué financia la beca, el plazo habitual y cómo postular." },
};

// a long award name leaves no room for the French or Spanish words after it, and the bare name is the English page's
// title: the word for "scholarship" in front keeps the three apart
export function localScholarshipTitles(lang: SeoLang, name: string): string[] {
  const k = WORDS[lang];
  const forms = nameForms(name);
  return [...forms.flatMap((n) => [k.seo(n), k.seoShort(n)]), ...forms.map((n) => `${k.one} ${n}`)];
}

export const localScholarshipDescription = (lang: SeoLang, summary: string) => metaDescription(`${summary.split(". ")[0]}. ${WORDS[lang].desc}`);
