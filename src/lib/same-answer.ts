// is this choice the applicant's answer? every list words things its own way ("Nigeria (NG)", "Fall / Automne 2027",
// "Bachelors degree or equivalent"), and the choices that look most alike are often the ones that differ: Niger and
// Nigeria, Lagos State University and the University of Lagos, Male and Female. so words are compared whole, never by
// their first letters; a country is matched by which country it is; a university by its whole name. when no choice is the
// answer there is none, however near one comes: the question goes to the agent, then to the applicant. pure
import { countryAbroad, countryByCode, countryNames, countryOf, languageOf, type Country } from "@/lib/country-codes";

const flat = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();

// the same answer in other words, whole. (countries and languages have names of their own)
const ALIASES: Record<string, string[]> = {
  male: ["man", "m", "male m", "mannlich", "homme", "masculin", "masculino", "hombre", "maschio", "maschile", "mannelijk", "mand", "mann", "mies", "mezczyzna", "muz", "ferfi", "erkek"],
  female: ["woman", "f", "female f", "weiblich", "femme", "feminin", "femenino", "mujer", "femmina", "femminile", "feminino", "vrouwelijk", "vrouw", "kvinna", "kvinde", "kvinne", "nainen", "kobieta", "zena", "kadin"],
  yes: ["true", "y", "oui", "si", "ja", "sim", "tak", "ano", "igen", "evet", "kylla", "da"],
  no: ["false", "n", "non", "nein", "nao", "nee", "nej", "nei", "nie", "ne", "nem", "hayir", "ei", "nu"],
  "prefer not to say": ["prefer not to answer", "decline to answer", "rather not say", "do not wish to disclose", "i prefer not to say", "not disclosed", "decline to state", "prefer not to disclose", "keine angabe"],
  "non binary": ["nonbinary", "non binary person"],
  "another gender": ["other gender", "gender not listed", "prefer to self describe", "self describe"],
  single: ["s", "never married", "unmarried", "ledig", "celibataire", "soltero", "soltera", "solteiro", "solteira", "celibe", "nubile", "ongehuwd"],
  married: ["m", "verheiratet", "marie", "mariee", "casado", "casada", "sposato", "sposata", "gehuwd", "gift"],
  divorced: ["d", "geschieden", "divorce", "divorcee", "divorciado", "divorciada", "divorziato", "divorziata", "gescheiden"],
  widowed: ["w", "widow", "widower", "verwitwet", "veuf", "veuve", "viudo", "viuda", "vedovo", "vedova"],
  "full time": ["fulltime", "ft"],
  "part time": ["parttime", "pt"],
  "search engine": ["internet search", "internet", "google", "web search", "online search", "search engine google", "online"],
  "school website": ["university website", "website", "university web site", "the university website", "institution website", "web site"],
  "social media": ["facebook", "instagram", "linkedin", "twitter", "x", "tiktok", "youtube"],
  "friend or family": ["friend", "family", "friends or family", "word of mouth", "recommendation"],
  "education fair": ["fair", "exhibition", "recruitment fair", "education exhibition", "event"],
  rankings: ["league tables", "league table", "ranking", "university rankings"],
  myself: ["self", "applicant", "i am the applicant", "the applicant", "student", "individual", "me", "for myself", "on my own behalf"],
};
const aliases = (v: string): string[] => {
  const hit = Object.entries(ALIASES).find(([k, al]) => k === v || al.includes(v));
  return hit ? [hit[0], ...hit[1]] : [];
};
// the other names the same thing goes by, to search a long list with ("United Kingdom": "UK", "Great Britain")
export function namesFor(value: string): string[] {
  const v = flat(value);
  const c = countryOf(value);
  return (c && !c.part ? countryNames(c.iso) : aliases(v)).filter((x) => flat(x) !== v && x.length > 1);
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
// "Mar", "03 - March", "Sept"
function monthOf(n: string): number {
  const w = n.split(" ").filter((x) => !/^\d+$/.test(x));
  return w.length === 1 ? MONTHS.findIndex((m) => m === w[0] || m.slice(0, 3) === w[0] || (m === "september" && w[0] === "sept")) : -1;
}

// ---- word by word
// one spelling for words that mean the same on a form
const SPELT: Record<string, string> = {
  autumn: "fall", automne: "fall", otono: "fall", herbst: "fall", sept: "september", jan: "january",
  printemps: "spring", primavera: "spring", fruhling: "spring", hiver: "winter", invierno: "winter", ete: "summer", verano: "summer", sommer: "summer",
  masters: "master", bachelors: "bachelor", doctorate: "doctor", doctoral: "doctor", postgraduate: "graduate", postgrad: "graduate", pg: "graduate", ug: "undergraduate", undergrad: "undergraduate",
  programme: "program", hons: "honours", honors: "honours",
};
// one of a kind: an MSc is a master's, a September start is a fall one. but an MSc isn't an MBA
const KIND: Record<string, string> = {
  msc: "master", ma: "master", mba: "master", meng: "master", mphil: "master", mres: "master", llm: "master", med: "master", mfa: "master", mph: "master", mpa: "master", mpp: "master", ms: "master",
  bsc: "bachelor", ba: "bachelor", beng: "bachelor", llb: "bachelor", bba: "bachelor", bed: "bachelor", btech: "bachelor", bs: "bachelor", bfa: "bachelor",
  phd: "doctor", dphil: "doctor", edd: "doctor", september: "fall", january: "spring",
};
const LITTLE = new Set(["the", "a", "an", "of", "and", "or", "for", "in", "to", "with", "s"]);
const TERMS = new Set(["term", "intake", "session", "semester", "entry", "start", "starting", "year", "time", "quarter", "trimester"]);
// words that say what sort of thing it is and leave the answer as it was: "Bachelor's degree", "Lagos State"
const PLAIN = new Set(["degree", "program", "study", "studie", "language", "level", "state", "province", "region", "country", "county", "city", "district", "statu", "mode", "course", "citizen", "citizenship", "national", "nationality", "equivalent", "honour", "division", "only", "option", "type", "i", "do", "am", "have"]);
// words that make it another answer: "Not applicable", "Outside the UK", "New York", "Step-father", "Mother-in-law", "Some college"
const TURNS = /^(not|no|non|never|without|none|dont|doesnt|isnt|havent|cannot|cant|neither|nor|outside|except|excluding|other|others|than|former|formerly|previous|previously|ex|pre|anti|half|step|foster|adoptive|law|grand|great|some|partial|incomplete|pending|expected|joint|dual|associate|assistant|vice|deputy|north|south|east|west|northern|southern|eastern|western|new|upper|lower|minor|outlying|greater|inner|central)$/;
const stem = (w: string) => (w.length > 4 && /[^sui]s$/.test(w) ? w.slice(0, -1) : w);
function seq(t: string): string[] {
  const out: string[] = [];
  for (const x of flat(t.replace(/\bfull[\s-]?time\b/gi, "fulltime").replace(/\bpart[\s-]?time\b/gi, "parttime")).split(" ")) {
    if (!x || LITTLE.has(x) || TERMS.has(x)) continue;
    const w = stem(SPELT[x] ?? x);
    if (w !== out[out.length - 1]) out.push(w); // "Fall / Automne 2027"
  }
  return out;
}
const kin = (a: string, b: string) => a === b || KIND[a] === b || KIND[b] === a;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => kin(w, b[i]));
// where one run of words sits inside another, or -1
const within = (a: string[], b: string[]) => {
  for (let i = 0; a.length && i + a.length <= b.length; i++) if (a.every((w, k) => kin(w, b[i + k]))) return i;
  return -1;
};
// "Lagos, Nigeria", "Female / Féminin", "B - Bachelor's", "University of Lagos (UNILAG)"
const bits = (t: string) => t.split(/[()[\]{}|/;:,•·]|\s[-–—]\s/).map((b) => b.trim()).filter((b) => flat(b));

const SCHOOL = /\b(universit\w*|universidad\w*|college|institut\w*|polytechnic\w*|politec\w*|academy|hochschule|ecole|seminary|conservatoire)\b/;
// a school's name is the whole of its name: the "American University of Nigeria" isn't the "University of Nigeria", and
// "Lagos State University of Education" isn't "Lagos State University". what follows a comma is where it is
function sameSchool(value: string, option: string): boolean {
  const a = seq(value);
  const b = seq(option);
  if (same(a, b)) return true;
  const theirs = bits(option);
  const i = theirs.findIndex((x) => same(a, seq(x)));
  if (i >= 0 && theirs.every((x, k) => k === i || !SCHOOL.test(flat(x)))) return true;
  const mine = bits(value);
  if (mine.length > 1 && SCHOOL.test(flat(mine[0])) && mine.slice(1).every((x) => !SCHOOL.test(flat(x))) && (same(seq(mine[0]), b) || (theirs.length > 1 && same(seq(mine[0]), seq(theirs[0])) && mine.slice(1).some((x) => theirs.slice(1).some((y) => same(seq(x), seq(y))))))) return true;
  // "University of Lagos Nigeria"
  return within(a, b) === 0 && !!countryOf(flat(option).split(" ").slice(-(b.length - a.length)).join(" "));
}

// how sure it is that this choice is the answer. 3: it's the same words. 2: the same with a note, a code or a plain word
// beside it. 0: not the answer
function near(a: string[], value: string, option: string): { sure: 0 | 2 | 3; extra: number } {
  const NO = { sure: 0 as const, extra: 0 };
  const b = seq(option);
  if (!a.length || !b.length) return NO;
  if (same(a, b) || (a.length === b.length && a.every((w) => b.some((x) => kin(w, x))) && b.every((w) => a.some((x) => kin(w, x))))) return { sure: 3, extra: 0 };
  // a line cut short in the middle of a word by the school's list ("Master of Science in Computer Engin"), or at 200
  // letters by us. one that stops at the end of a word is another answer
  const v = flat(value);
  const o = flat(option);
  if ((o.length >= 25 && v.startsWith(o) && /[a-z0-9]{4}$/.test(o) && /^[a-z0-9]/.test(v.slice(o.length))) || (v.length >= 190 && o.startsWith(v))) return { sure: 3, extra: 0 };
  const extra = Math.abs(b.length - a.length) || 1;
  // what's left of the longer once the shorter is taken out of it, when that's only plain words and figures
  const over = (long: string[], short: string[]) => {
    const at = within(short, long);
    return at >= 0 && [...long.slice(0, at), ...long.slice(at + short.length)].every((w) => PLAIN.has(w) || /^\d+$/.test(w));
  };
  if (over(b, a) || over(a, b)) return { sure: 2, extra };
  const theirs = bits(option);
  const i = theirs.length > 1 ? theirs.findIndex((x) => over(seq(x), a)) : -1;
  if (i >= 0 && !theirs.slice(0, i).some((x) => seq(x).some((w) => TURNS.test(w)))) return { sure: 2, extra };
  const mine = value.includes("/") ? [] : bits(value);
  return mine.length > 1 && same(seq(mine[0]), b) ? { sure: 2, extra } : NO;
}

function country(c: Country, options: string[]): { hit: string | null } | null {
  let at = options.map((o) => ({ o, c: countryOf(o) })).filter((x) => x.c !== null) as { o: string; c: Country }[];
  // a list of countries in another language
  if (at.length < Math.min(3, options.length)) {
    const there = options.map((o) => ({ o, c: countryOf(o) ?? (countryAbroad(o) ? { iso: countryAbroad(o)!, plain: true } : null) })).filter((x) => x.c !== null) as { o: string; c: Country }[];
    if (there.length > at.length) at = there;
  }
  if (!at.length) return null;
  const here = at.filter((x) => x.c.iso === c.iso);
  const own = here.filter((x) => x.c.part === c.part);
  const left = own.length || !c.part ? own : here.filter((x) => !x.c.part); // England, on a list that only has the United Kingdom
  const clear = left.length > 1 ? left.filter((x) => x.c.plain) : left;
  return { hit: clear.length === 1 ? clear[0].o : null };
}

const PROMPT = /^(select|choose|please|pick|bitte|veuillez|selecciona|seleccione|elija|scegli|selecione)\b|^$/;
// the choice that is this answer, or null. sure: how certain to be. a list that hasn't all been seen needs 3, since the
// real one may still be to come
export function sameOption(value: string, options: string[], sure: 2 | 3 = 2): string | null {
  const v = flat(value);
  if (!value.trim() || !options.length) return null;
  const opts = options.map((o) => ({ o, n: flat(o) })).filter((x) => !PROMPT.test(x.n));
  const exact = v && opts.find((x) => x.n === v);
  if (exact) return exact.o;
  const c = countryOf(value);
  const land = c && country(c, options.filter((o) => o.trim()));
  if (land && (land.hit || !languageOf(value))) return land.hit; // "French" is a people and a language
  if (!v) return null;
  const other = aliases(v);
  const also = other.length ? opts.find((x) => other.includes(x.n)) : undefined;
  if (also) return also.o;
  // "Oui / Yes", "Yes, I do"; not "No preference" for No
  if (v === "yes" || v === "no") {
    const says = new RegExp(`^\\W*${v}\\b\\s*([,;:.!/|(–—-]|(i|we|it|my|the|this|he|she|they|not|thank)\\b)`, "i");
    const both = (o: string) => [["yes", "no"], ["y", "n"]].some((p) => p.every((w) => bits(o).some((b) => flat(b) === w)));
    const hits = opts.filter((x) => (says.test(x.o) || bits(x.o).some((b) => other.includes(flat(b)))) && !both(x.o));
    return hits.length === 1 ? hits[0].o : null;
  }
  const m = /^\d{1,2}$/.test(v) ? Number(v) - 1 : monthOf(v);
  if (m >= 0 && m < 12) {
    const months = opts.filter((x) => monthOf(x.n) === m);
    if (months.length === 1 && opts.filter((x) => monthOf(x.n) >= 0).length > (sure === 3 ? 0 : 1)) return months[0].o;
    const figure = opts.filter((x) => /^\d{1,2}$/.test(x.n) && Number(x.n) === m + 1);
    if (figure.length === 1) return figure[0].o;
  }
  if (SCHOOL.test(v)) {
    const schools = opts.filter((x) => sameSchool(value, x.o));
    return schools.length === 1 ? schools[0].o : null;
  }
  const l = languageOf(value);
  if (l) {
    const there = opts.length === options.filter((o) => o.trim()).length ? opts.map((x) => x.o) : options;
    const hits = there.filter((o) => languageOf(o) === l);
    if (hits.length === 1) return hits[0];
  }
  const a = seq(value);
  const all = opts.map((x) => ({ o: x.o, ...near(a, value, x.o) })).filter((x) => x.sure >= sure);
  const top = Math.max(0, ...all.map((x) => x.sure));
  const best = all.filter((x) => x.sure === top).sort((x, y) => x.extra - y.extra);
  if (best.length === 1 || (best.length > 1 && best[0].extra < best[1].extra)) return best[0].o;
  // a list all in short ("Mon", "Tue")
  if (sure < 3 && opts.length > 2 && opts.every((x) => /^[a-z]{3,4}$/.test(x.n))) {
    const hits = opts.filter((x) => v.startsWith(x.n));
    if (hits.length === 1) return hits[0].o;
  }
  return null;
}
// two countries, or two universities with a name in common, and not the same one: whoever picked it, it isn't the answer
export function clashes(value: string, option: string): boolean {
  const [a, b] = [countryOf(value), countryOf(option)];
  if (a && b) return a.iso !== b.iso;
  const [v, o] = [flat(value), flat(option)];
  if (!SCHOOL.test(v) || !SCHOOL.test(o) || sameSchool(value, option) || sameSchool(option, value)) return false;
  const named = (t: string) => seq(t).filter((w) => !SCHOOL.test(w) && !PLAIN.has(w) && !TURNS.test(w));
  return named(value).some((w) => named(option).includes(w));
}

// what a control shows is this choice: its words, the start of them, as many as fit, or a short code for it ("NG")
export function shownAs(shows: string, text: string): boolean {
  const s = flat(shows);
  const t = flat(text);
  if (!s) return false;
  if (s === t || ` ${s} `.includes(` ${t} `) || (s.length > 2 && t.startsWith(`${s} `)) || (/(…|\.\.\.)\s*$/.test(shows) && s.length > 2 && t.startsWith(s))) return true;
  if (!/^[A-Z]{2,3}$/.test(shows.trim())) return false;
  const c = countryOf(text);
  const code = countryByCode(shows.trim());
  return !c || !code || code === c.iso;
}

// the choices worth showing from a long list: those most like what's wanted, and "Other". in the list's own order
export function nearest(wants: string[], options: string[], n: number): string[] {
  if (options.length <= n) return options;
  const parts = (t: string) => {
    const x = ` ${flat(t)} `;
    return new Set(Array.from({ length: Math.max(0, x.length - 2) }, (_, i) => x.slice(i, i + 3)));
  };
  const sought = [...new Set(wants.flatMap((w) => [w, ...namesFor(w)]))].map(parts).filter((w) => w.size);
  const like = (o: string) => {
    if (/^\W*(other|another|not listed|not on (the|this) list|none|n\/a|not applicable)\b/i.test(o)) return 1;
    const p = [...parts(o)];
    return Math.max(0, ...sought.map((w) => (2 * p.filter((x) => w.has(x)).length) / (p.length + w.size)));
  };
  return options
    .map((o, i) => ({ o, i, s: like(o) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.o);
}
