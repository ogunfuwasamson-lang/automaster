import { countryCode } from "@/lib/country-codes";
// turns a portal page's fields into values from the fill sheet. pure; the model only ever picks a sheet KEY,
// never writes a value, so it can't invent facts about the applicant.
import { ABOUT_HELP, ABOUT_SELF, CERTIFY, NEVER_FILL, OTHER_PERSON, keyForLabel, type FillSheet } from "@/lib/fillsheet";
import { cleanLabel as cleanLabelLocal } from "@/lib/labels";

export interface PageField {
  id: string; // runner's handle for the element
  label: string;
  type: string; // text, email, tel, date, number, textarea, select, radio, checkbox, file
  name?: string;
  options?: string[]; // select / radio choices, as shown
  required?: boolean;
  combo?: boolean; // a search-as-you-type box: type the value, then pick it from the list that appears
  aria?: boolean; // a dropdown that is a button opening a list (salesforce lightning): open it, then click the option
  maxLength?: number; // the most characters the box takes
  // how the box is worked, when it isn't a plain one (runner-controls.ts says, engine-controls.ts works it): a list of
  // any make, a list to type in, a date or calendar box, a date in little parts, a phone box, an editor, a drawn tick box
  // or set of choices, a button that opens the file picker, a box answered from a search window of its own
  how?: "lookup" | "list" | "datalist" | "date" | "parts" | "tel" | "rich" | "tick" | "choice" | "opener";
  many?: boolean; // the list takes several answers
  part?: "day" | "month" | "year"; // which part of one date this box holds
}

export type Fill =
  | { id: string; action: "fill"; value: string; source: string }
  | { id: string; action: "choose"; option: string; source: string }
  | { id: string; action: "check"; source: string }
  | { id: string; action: "upload"; file: string; source: string } // file = sheet file key
  | { id: string; action: "skip"; reason: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const ALIASES: Record<string, string[]> = {
  nigeria: ["nigerian", "ng", "nga", "federal republic of nigeria"],
  "united states": ["usa", "us", "united states of america", "american"],
  "united kingdom": ["uk", "great britain", "british", "england"],
  male: ["man", "m", "male m", "mannlich", "homme", "masculin", "masculino", "hombre", "maschio", "maschile", "mannelijk", "mand", "mann", "mies", "mezczyzna", "muz", "ferfi", "erkek"],
  female: ["woman", "f", "female f", "weiblich", "femme", "feminin", "femenino", "mujer", "femmina", "femminile", "feminino", "vrouwelijk", "vrouw", "kvinna", "kvinde", "kvinne", "nainen", "kobieta", "zena", "kadin"],
  yes: ["true", "y", "oui", "si", "ja", "sim", "tak", "ano", "igen", "evet", "kylla", "da"],
  no: ["false", "n", "non", "nein", "nao", "nee", "nej", "nei", "nie", "ne", "nem", "hayir", "ei", "nu"],
  "prefer not to say": ["prefer not to answer", "decline to answer", "rather not say", "do not wish to disclose", "i prefer not to say", "not disclosed", "decline to state", "prefer not to disclose"],
  "non binary": ["nonbinary", "non binary person"],
  "another gender": ["other gender", "gender not listed", "prefer to self describe", "self describe"],
  english: ["anglais", "ingles", "englisch"],
  french: ["francais", "frances"],
  "full time": ["full-time", "fulltime", "ft"],
  "part time": ["part-time", "parttime", "pt"],
  "search engine": ["internet search", "internet", "google", "web search", "online search", "search engine google", "online"],
  "school website": ["university website", "website", "university web site", "the university website", "institution website", "web site"],
  "social media": ["facebook", "instagram", "linkedin", "twitter", "x", "tiktok", "youtube"],
  "friend or family": ["friend", "family", "friends or family", "word of mouth", "recommendation"],
  "education fair": ["fair", "exhibition", "recruitment fair", "education exhibition", "event"],
  rankings: ["league tables", "league table", "ranking", "university rankings"],
  myself: ["self", "applicant", "i am the applicant", "the applicant", "student", "individual", "me", "for myself", "on my own behalf"],
};

// words that mean the same thing on forms, often bilingual ("Fall / Automne 2027"): mapped to one spelling
const SYNONYM: Record<string, string> = {
  autumn: "fall", automne: "fall", otono: "fall", herbst: "fall", sept: "fall", september: "fall",
  printemps: "spring", primavera: "spring", fruhling: "spring", january: "spring", jan: "spring",
  hiver: "winter", invierno: "winter",
  ete: "summer", verano: "summer", sommer: "summer",
  masters: "master", msc: "master", ma: "master", mba: "master", meng: "master", graduate: "graduate", postgraduate: "graduate", pg: "graduate",
  bachelors: "bachelor", undergraduate: "undergraduate", ug: "undergraduate",
  fulltime: "full", parttime: "part",
};
const STOP = new Set(["the", "a", "an", "of", "and", "or", "for", "in", "to", "term", "intake", "session", "semester", "entry", "start", "year", "time"]);
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const tokens = (s: string) =>
  norm(fold(s).replace(/full[\s-]?time/gi, "fulltime").replace(/part[\s-]?time/gi, "parttime"))
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .map((w) => SYNONYM[w] ?? w);

// the other names the same thing goes by, to search a long list with ("United Kingdom": "uk", "great britain"…)
export function namesFor(value: string): string[] {
  const v = norm(fold(value));
  const hit = Object.entries(ALIASES).find(([k, al]) => k === v || al.includes(v));
  return hit ? [hit[0], ...hit[1]].filter((x) => x !== v && x.length > 1) : [];
}

// pick the option that best matches a sheet value ("Nigeria" -> "Nigeria (NG)", "fall 2027" -> "Fall / Automne 2027")
export function bestOption(value: string, options: string[]): string | null {
  const v = norm(fold(value));
  if (!v || !options.length) return null;
  const opts = options.map((o) => ({ o, n: norm(fold(o)) })).filter((x) => x.n && !/^(select|choose|please|--)/.test(x.n));
  const exact = opts.find((x) => x.n === v);
  if (exact) return exact.o;
  const alias = Object.entries(ALIASES).find(([k, al]) => k === v || al.includes(v));
  if (alias) {
    const names = [alias[0], ...alias[1]];
    const hit = opts.find((x) => names.includes(x.n) || names.some((n) => x.n.split(" ").join(" ") === n));
    if (hit) return hit.o;
  }
  const starts = opts.filter((x) => x.n.startsWith(v) || v.startsWith(x.n));
  if (starts.length === 1) return starts[0].o;
  const contains = opts.filter((x) => x.n.includes(v));
  if (contains.length === 1) return contains[0].o;
  // month numbers to names
  if (/^\d{1,2}$/.test(v)) {
    const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    const name = months[Number(v) - 1];
    const m = name && opts.find((x) => x.n === name || x.n === name.slice(0, 3) || x.n === String(Number(v)) || x.n === v.padStart(2, "0"));
    if (m) return m.o;
  }
  // every word of the value appears in the option (after synonyms), on either side of a bilingual "/":
  // "Fall 2027" -> "Fall / Automne 2027", "Full-time" -> "Full time study". the closest fit wins, only if it's clear.
  const want = [...new Set(tokens(value))];
  if (!want.length) return null;
  const scored = opts
    .map((x) => {
      const have = new Set(tokens(x.o));
      const all = want.every((w) => have.has(w));
      return { o: x.o, all, extra: have.size - want.filter((w) => have.has(w)).length };
    })
    .filter((x) => x.all)
    .sort((a, b) => a.extra - b.extra);
  if (scored.length === 1 || (scored.length > 1 && scored[0].extra < scored[1].extra)) return scored[0].o;
  return null;
}

function essayFor(label: string, sheet: FillSheet) {
  const l = norm(label);
  if (!/(essay|statement|purpose|personal|motivation|why|goals|cover letter|describe|tell us)/.test(l)) return null;
  let best: { id: string; score: number } | null = null;
  for (const e of sheet.essays) {
    const words = new Set(norm(`${e.title} ${e.prompt ?? ""}`).split(" ").filter((w) => w.length > 3));
    const score = l.split(" ").filter((w) => words.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { id: e.artifact_id, score };
  }
  if (best) return best.id;
  return sheet.essays.length === 1 ? sheet.essays[0].artifact_id : null;
}

function fileFor(label: string, sheet: FillSheet): string | null {
  const l = norm(label);
  const has = (k: string) => sheet.files.some((f) => f.key === k);
  if (/(resume|cv|curriculum)/.test(l) && has("cv")) return "cv";
  if (/(transcript|academic record|marksheet|mark sheet)/.test(l) && has("transcript")) return "transcript";
  if (/(degree certificate|diploma|certificate)/.test(l) && has("degree_cert")) return "degree_cert";
  if (/(score report|test score)/.test(l) && has("test_score")) return "test_score";
  const essay = essayFor(label, sheet);
  return essay ? `essay:${essay}` : null;
}

// when the question text is unclear, the answers can give it away
export function keyForOptions(options: string[]): string | null {
  const o = options.map((x) => x.toLowerCase().trim());
  // a field whose label says nothing useful ("My details") still gives itself away by its options
  if (o.some((x) => /^(male|man|m)$/.test(x)) && o.some((x) => /^(female|woman|f)$/.test(x))) return "gender";
  if (o.filter((x) => /^(mr|mrs|ms|miss|mx|dr)\.?$/.test(x)).length >= 3) return "title";
  if (o.filter((x) => /\+\s?\d{1,3}\b|\(\+?\d{1,3}\)/.test(x)).length >= 10) return "phone_country_code";
  if (o.filter((x) => /^(single|married|divorced|widowed|separated)\b/.test(x)).length >= 3) return "marital_status";
  if (o.some((x) => /full.?time/.test(x)) && o.some((x) => /part.?time/.test(x))) return "study_mode";
  if (o.some((x) => /myself|my own behalf/.test(x)) && o.some((x) => /agent/.test(x))) return "applying_as";
  return null;
}

export { cleanLabel } from "@/lib/labels";

// an answer the applicant gave to this same question before (on any school's portal)
export function answerFor(label: string, sheet: FillSheet, options: string[] = []): string | null {
  const l = norm(cleanLabelLocal(label, options));
  if (!l || !sheet.answers?.length) return null;
  const exact = sheet.answers.find((a) => norm(a.question) === l);
  if (exact) return exact.key;
  // about AI or who helped, "nearly the same" can mean the opposite ("I used…", "I did not use…")
  if (ABOUT_HELP.test(label)) return null;
  // nearly the same wording ("Country of birth" vs "Country of birth *"): most words in common
  const words = new Set(l.split(" ").filter((w) => w.length > 2));
  if (words.size < 2) return null;
  let best: { key: string; score: number } | null = null;
  for (const a of sheet.answers) {
    const aw = norm(a.question).split(" ").filter((w) => w.length > 2);
    if (aw.length < 2) continue;
    const common = aw.filter((w) => words.has(w)).length;
    const score = common / Math.max(words.size, aw.length);
    if (score >= 0.8 && (!best || score > best.score)) best = { key: a.key, score };
  }
  return best?.key ?? null;
}

// first pass: rules only. returns fills plus the fields the model should look at.
export function mapByRules(fields: PageField[], sheet: FillSheet): { fills: Fill[]; unresolved: PageField[] } {
  const hasCodeBox = fields.some((x) => keyForLabel(x.label) === "phone_country_code" || (x.type === "select" && keyForOptions(x.options ?? []) === "phone_country_code"));
  const fills: Fill[] = [];
  const unresolved: PageField[] = [];
  // three bare boxes "Year" / "Month" / "Day" on one page are a date of birth (calgary's eID sign-up). a day box
  // is the giveaway: education and work dates ask month and year only
  const bare = (f: PageField, w: RegExp) => w.test(cleanLabelLocal(f.label, f.options).trim());
  const dobParts = new Map<string, string>();
  const y = fields.filter((f) => bare(f, /^(year|yyyy)\b/i));
  const m = fields.filter((f) => bare(f, /^(month|mm)\b/i));
  const dd = fields.filter((f) => bare(f, /^(day|dd)\b/i));
  if (y.length === 1 && m.length === 1 && dd.length === 1) {
    dobParts.set(y[0].id, "dob_year");
    dobParts.set(m[0].id, "dob_month");
    dobParts.set(dd[0].id, "dob_day");
  }
  for (const f of fields) {
    const part = dobParts.get(f.id);
    const rp = part ? resolve(f, part, sheet) : null;
    if (rp) {
      fills.push(rp);
      continue;
    }
    const text = `${f.label} ${f.name ?? ""}`;
    if (NEVER_FILL.test(text) || f.type === "password") {
      fills.push({ id: f.id, action: "skip", reason: "you fill this one" });
      continue;
    }
    // "I don't have a UCID and wish to register a guest account": someone who never studied at the school has no
    // number of its own (calgary refused the form until this was ticked)
    if (f.type === "checkbox" && NO_SCHOOL_ID.test(f.label) && sheet.fields.has_school_id === "No") {
      fills.push({ id: f.id, action: "check", source: "has_school_id" });
      continue;
    }
    if (f.type === "checkbox" && ABOUT_HELP.test(f.label)) {
      const said = answerFor(f.label, sheet, f.options);
      const theirs = said ? resolve(f, said, sheet) : null;
      fills.push(theirs ?? { id: f.id, action: "skip", reason: "about AI or who helped you: yours to answer" });
      continue;
    }
    if (f.type === "checkbox" && CERTIFY.test(f.label)) {
      fills.push(sheet.attested ? { id: f.id, action: "check", source: "your packet attestation" } : { id: f.id, action: "skip", reason: "certification: needs your attestation" });
      continue;
    }
    if (f.type === "file") {
      const file = fileFor(f.label, sheet);
      if (file) fills.push({ id: f.id, action: "upload", file, source: file });
      else unresolved.push(f);
      continue;
    }
    if (f.type === "textarea") {
      const essay = essayFor(f.label, sheet);
      if (essay) {
        fills.push({ id: f.id, action: "fill", value: sheet.essays.find((e) => e.artifact_id === essay)!.text, source: `essay:${essay}` });
        continue;
      }
    }
    const answered = answerFor(f.label, sheet, f.options);
    const ra = answered ? resolve(f, answered, sheet) : null;
    if (ra) {
      fills.push(ra);
      continue;
    }
    const res = residency(f, sheet);
    if (res) {
      fills.push(res);
      continue;
    }
    let key = keyForLabel(f.label) ?? (f.name ? keyForLabel(f.name.replace(/[_\-.[\]]+/g, " ")) : null) ?? keyForOptions(f.options ?? []);
    // a date-of-birth dropdown known only by its field name ("createdobday" under a "My details" heading)
    if (!key && f.type === "select" && /dob|birth/i.test(`${f.name ?? ""}`) && datePart(f.options ?? [])) key = "date_of_birth";
    // a number box next to its own dialling-code box takes the number without the code
    if (key === "phone" && f.type !== "select" && hasCodeBox) key = sheet.fields.phone_number ? "phone_number" : key;
    const r = key ? resolve(f, key, sheet) : null;
    if (r) fills.push(r);
    else if (key && !sheet.fields[key] && !key.startsWith("essay:")) fills.push({ id: f.id, action: "skip", reason: `missing:${key}` });
    else unresolved.push(f);
  }
  return { fills, unresolved };
}

// "will you be ordinarily resident in the UK for three years before the course begins?": someone who lives in
// another country now can't have been. answered only when the place named is plainly not where they live
const RESIDENT = /\b(ordinarily|normally|usually)\s+resident\s+in\s+(the\s+)?(uk|united kingdom|england|scotland|wales|great britain|eu|european union|eea|canada|ireland|australia|usa|united states)\b.*\b(three|3|five|5)\s+years\b/i;
const PLACE: Record<string, RegExp> = { uk: /united kingdom|^uk$|england|scotland|wales|britain/i, eu: /austria|belgium|bulgaria|croatia|cyprus|czech|denmark|estonia|finland|france|germany|greece|hungary|ireland|italy|latvia|lithuania|luxembourg|malta|netherlands|poland|portugal|romania|slovakia|slovenia|spain|sweden/i };
export function residency(f: PageField, sheet: FillSheet): Fill | null {
  const m = f.label.match(RESIDENT);
  const lives = sheet.fields.lives_in ?? sheet.fields.country;
  if (!m || !lives || (f.type !== "radio" && f.type !== "select")) return null;
  const place = m[3].toLowerCase().replace(/^(united kingdom|england|scotland|wales|great britain)$/, "uk").replace(/^(european union|eea)$/, "eu");
  const here = (PLACE[place] ?? new RegExp(place.replace(/^usa$/, "united states"), "i")).test(lives);
  if (here) return null; // they live there: how long is theirs to say
  const no = (f.options ?? []).find((o) => /^\s*no\b/i.test(o));
  return no ? { id: f.id, action: "choose", option: no, source: "lives_in" } : null;
}

const NO_SCHOOL_ID = /^\s*i\s+(do not|don't|dont)\s+have\s+(a|an|my)?\s*[\w .'&-]{0,30}\b(id|ucid|student\s*(number|id)|number|identifier|matricul\w*)\b/i;

// turn a chosen sheet key into a fill for this field (or null if the sheet has no usable value)
// a select labelled only "date of birth" is one part of a split date: tell which from its options
export function datePart(options: string[]): "day" | "month" | "year" | null {
  const o = options.map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (o.some((x) => /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(x)) || o.includes("month") || o.includes("mm") || o.includes("mon")) return "month";
  if (o.some((x) => /^(19|20)\d\d$/.test(x)) || o.includes("year") || o.includes("yyyy")) return "year";
  const nums = o.filter((x) => /^\d{1,2}$/.test(x)).map(Number);
  if (o.includes("day") || o.includes("dd") || (nums.length >= 28 && Math.max(...nums) === 31)) return "day";
  if (nums.length === 12 && Math.max(...nums) === 12) return "month";
  return null;
}

// options that are terms of entry: most name a season or month and a year
export const termList = (options: string[]) => {
  const o = options.filter((x) => x.trim() && !/^(select|choose|please|--)/i.test(x.trim()));
  return o.length >= 2 && o.filter((x) => /\b(fall|autumn|automne|spring|printemps|summer|été|ete|winter|hiver|january|september|jan|sept?)\b.*\b20\d\d\b|\b20\d\d\b.*\b(fall|autumn|spring|summer|winter)\b/i.test(x)).length >= Math.ceil(o.length / 2);
};

const RELATED: Record<string, string[]> = {
  application_type: ["entry_term", "entry_start", "level", "degree", "study_mode"],
  entry_term: ["entry_start", "entry_season"],
  entry_start: ["entry_term", "entry_season"],
  entry_season: ["entry_term", "entry_start"],
  level: ["application_type", "degree"],
  degree: ["level", "application_type", "program"],
  program: ["degree", "field_of_interest"],
  study_mode: ["application_type"],
  phone_country_code: ["lives_in", "country", "citizenship"],
  citizenship: ["nationality", "country"],
  first_language: ["english_first_language"],
  english_first_language: ["first_language"],
};

// the applicant's own identity: never typed into a box about someone else
const SELF_KEY = /^(first_name|last_name|middle_name|full_name|preferred_name|other_names|legal_\w+|email|phone\w*|date_of_birth|dob_\w+|title|gender|city_of_birth|country_of_birth|username\w*)$/;

export function resolve(f: PageField, key: string, sheet: FillSheet): Fill | null {
  // a parent's, guardian's or emergency contact's name, email or phone (whatever picked the key: a rule, the model,
  // or what earlier applicants' runs learned) is that person's, or the applicant is asked
  if (SELF_KEY.test(key) && OTHER_PERSON.test(f.label) && !ABOUT_SELF.test(f.label)) return null;
  if (key === "date_of_birth" && f.type === "select") {
    const part = datePart(f.options ?? []);
    if (part) key = `dob_${part}`;
  }
  // "Sep 2027" style start lists: match the month-year
  if (key === "entry_start" && (f.type === "select" || f.type === "radio") && sheet.fields.entry_start) {
    const [mon, yr] = sheet.fields.entry_start.split(" ");
    const hit = (f.options ?? []).find((o) => o.toLowerCase().includes(mon.slice(0, 3).toLowerCase()) && o.includes(yr));
    if (hit) return { id: f.id, action: "choose", option: hit, source: key };
  }
  if (key.startsWith("essay:")) {
    const e = sheet.essays.find((x) => `essay:${x.artifact_id}` === key);
    if (!e) return null;
    return f.type === "file" ? { id: f.id, action: "upload", file: key, source: key } : { id: f.id, action: "fill", value: e.text, source: key };
  }
  if (f.type === "file") return sheet.files.some((x) => x.key === key) ? { id: f.id, action: "upload", file: key, source: key } : null;
  const value = sheet.fields[key];
  if (!value) return null;
  // "do you have a … number?" keys answer a yes/no question. a box that wants the number itself stays empty
  // (calgary's optional UCID box got "No" and the form refused it)
  if (/^has_/.test(key) && f.type !== "select" && f.type !== "radio" && f.type !== "checkbox") return null;
  // "are you registering on behalf of someone / through an agent?" with Yes / No: applying for oneself is No
  if (key === "applying_as" && /^myself$/i.test(value) && (f.type === "select" || f.type === "radio")) {
    const opts = f.options ?? [];
    const no = opts.find((o) => /^\s*no\b/i.test(o));
    if (no && opts.some((o) => /^\s*yes\b/i.test(o)) && !opts.some((o) => /self|applicant|myself/i.test(o))) return { id: f.id, action: "choose", option: no, source: key };
  }
  if (f.type === "select" || f.type === "radio") {
    // a list of terms under a label that says "type" (mcgill's "Application Type": "Fall / Automne 2027",
    // "Postdoctoral ... Graduate Research Trainee"): the term decides it. matching "Graduate" against the words
    // picked the postdoc option
    if (key === "application_type" && termList(f.options ?? []) && sheet.fields.entry_term) {
      const t = bestOption(sheet.fields.entry_term.replace(/-/g, " "), f.options ?? []);
      return t ? { id: f.id, action: "choose", option: t, source: "entry_term" } : null;
    }
    const opt = bestOption(value, f.options ?? []);
    if (opt) return { id: f.id, action: "choose", option: opt, source: key };
    // the label pointed at one key but the options speak about another: "Application type" whose options are
    // terms ("Fall / Automne 2027"), an "intake" list of degree levels. try the keys these questions get confused with.
    for (const k of RELATED[key] ?? []) {
      const alt = sheet.fields[k] ? bestOption(sheet.fields[k], f.options ?? []) : null;
      if (alt) return { id: f.id, action: "choose", option: alt, source: k };
    }
    // a language the list doesn't name ("Yoruba" against English / Français / Other): the list's "Other"
    if (/language/.test(key) && !/^english_/.test(key)) {
      const other = (f.options ?? []).find((o) => /^\s*(other|autre|another)\b/i.test(o));
      if (other && !(f.options ?? []).some((o) => norm(fold(o)).includes(norm(fold(value))))) return { id: f.id, action: "choose", option: other, source: key };
    }
    // a US/Canada-style state list that doesn't have the applicant's state or region: its "not applicable" choice
    if (key === "state") {
      const na = (f.options ?? []).find((o) => /^\s*(not applicable|n\/a|none|other|outside (the )?(us|u\.s\.|united states|canada)|international|foreign|non-us|not in (the )?(us|list))\b/i.test(o));
      if (na) return { id: f.id, action: "choose", option: na, source: key };
    }
    return null;
  }
  // yes/no boxes are the applicant's call: only ticked when they answered yes to this question
  // a tick box is ticked only on an answer the applicant gave, or "course not finished yet" for a course still running
  if (f.type === "checkbox") return (key.startsWith("answer:") || /^edu\d_in_progress$/.test(key)) && /^(yes|y|true|i agree|agree|i do|correct)\b/i.test(value) ? { id: f.id, action: "check", source: key } : null;
  // a country box that takes 2 or 3 characters wants the code ("NGA"), not the name
  if ((f.maxLength === 2 || f.maxLength === 3) && /country|citizenship|nationality/i.test(`${key} ${f.label} ${f.name ?? ""}`)) {
    const code = countryCode(value, f.maxLength);
    if (code) return { id: f.id, action: "fill", value: code, source: key };
  }
  if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  if (f.type === "number" && !/^-?\d+(\.\d+)?$/.test(value)) return null;
  if (f.type === "email" && !/@/.test(value)) return null;
  return { id: f.id, action: "fill", value, source: key };
}

// the menu the model picks from: keys only, with a short preview so it can tell edu1 from edu2
export function keyMenu(sheet: FillSheet): string {
  const fields = Object.entries(sheet.fields).map(([k, v]) => `${k}: ${v.length > 50 ? `${v.slice(0, 50)}…` : v}`);
  const essays = sheet.essays.map((e) => `essay:${e.artifact_id}: ${e.title}${e.prompt ? ` (${e.prompt.slice(0, 80)})` : ""}`);
  const files = sheet.files.filter((f) => !f.key.startsWith("essay:")).map((f) => `${f.key}: file, ${f.label}`);
  // answers show the question they answer, so the model can match a reworded portal question
  const answers = (sheet.answers ?? []).map((a) => `${a.key}: answers "${a.question.slice(0, 80)}"`);
  return [...fields.filter((x) => !x.startsWith("answer:")), ...answers, ...essays, ...files].join("\n");
}
