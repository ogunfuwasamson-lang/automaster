// the meta description search engines show: Bing flags any outside 25 to 160 characters (Bing Webmaster Tools,
// 26 nov 2026). the page itself keeps the full text; only the <meta> gets the short form: whole sentences that fit,
// else cut at a clause or word, with an ellipsis. pure, so it's tested.
export const META_MAX = 160;

export function metaDescription(s: string, max = META_MAX): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  let out = "";
  for (const p of t.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? []) {
    if ((out + p).trim().length > max) break;
    out += p;
  }
  if (out.trim().length >= 70) return out.trim();
  const cut = t.slice(0, max - 1);
  const at = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf(": "), cut.lastIndexOf("; "), cut.lastIndexOf(" ("));
  const base = at >= 90 ? cut.slice(0, at) : cut.slice(0, cut.lastIndexOf(" "));
  return `${base.replace(/[\s,;:(–-]+$/, "")}…`;
}

// the <title> search engines show: Google cuts titles past about 60 characters and Semrush's site audit flags
// them (Semrush, 12 dec 2026). the layout's "%s | Ivyward" template added 10 characters to every page, so most
// titles ran long. each page now passes its title options, best first, and gets back an absolute title: the
// first option that fits with " | Ivyward" after it (brand at the end), else the first that fits alone, else
// the shortest, cut at a word. the text before a ":" or " (" counts as a shorter option too. pure, so it's tested.
export const TITLE_MAX = 60;
export const TITLE_BRAND = " | Ivyward";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function heads(s: string): string[] {
  const out: string[] = [];
  for (const sep of [" (", ":", " : ", "："]) {
    const at = s.indexOf(sep);
    if (at >= 15) out.push(s.slice(0, at).trim());
  }
  return out;
}

export function titleText(...options: string[]): string {
  const given = options.map(clean).filter(Boolean);
  const all = [...given, ...given.flatMap(heads)].filter((x, i, a) => a.indexOf(x) === i);
  const branded = all.find((o) => o.length + TITLE_BRAND.length <= TITLE_MAX);
  if (branded) return branded + TITLE_BRAND;
  const plain = all.find((o) => o.length <= TITLE_MAX);
  if (plain) return plain;
  const shortest = [...all].sort((a, b) => a.length - b.length)[0] ?? "";
  const cut = shortest.slice(0, TITLE_MAX - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 30 ? cut.lastIndexOf(" ") : cut.length).replace(/[\s,;:(–-]+$/, "")}…`;
}

export const pageTitle = (...options: string[]) => ({ absolute: titleText(...options) });

// "Swedish Institute Scholarships for Global Professionals (SISGP)" -> the full name, the name without the
// bracket, and the bracketed short name, so a long award name still gets a title that fits.
export function nameForms(name: string): string[] {
  const inBracket = name.match(/\(([^)]+)\)/)?.[1];
  const bare = name.replace(/\s*\([^)]*\)/g, "").trim();
  return [name, bare, ...(inBracket && /^[A-Z/Ü\s.]{2,12}$/.test(inBracket) ? [inBracket] : [])].filter((x, i, a) => x && a.indexOf(x) === i);
}
