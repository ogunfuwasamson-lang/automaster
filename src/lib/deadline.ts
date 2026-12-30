// which date an application has to be in by. one picker for everything that shows or acts on a deadline: the free
// shortlist, the agents' research, the daily re-check, share cards, the public pages and the MCP tools.
//
// there used to be three, and the ones that ignored the notes put wrong dates on real applications (audit, 22 dec
// 2026): stony brook's "Spring 2027 - Domestic" for a fall applicant from abroad, ETH's "Swiss Bachelor's only" window
// for 23 people it had already closed to, mcgill's scholarship form instead of its application. the research records
// every date a school prints, so most of the work is knowing which rows aren't this applicant's deadline. pure.

export type Round = { round?: string | null; date?: string | null; notes?: string | null; intake?: string | null; funding_priority?: string | null };

export interface Applicant {
  term?: string | null; // "Fall 2027", from the profile. empty: the coming autumn
  citizenship?: string | null;
  otherCitizenship?: string | null;
}
// the parts of a profile that decide which rounds are theirs
export const applicantOf = (p: { goals?: { target_term?: string | null } | null; identity?: { citizenship?: string | null; other_citizenship?: string | null } | null } | null | undefined): Applicant => ({
  term: p?.goals?.target_term ?? null,
  citizenship: p?.identity?.citizenship ?? null,
  otherCitizenship: p?.identity?.other_citizenship ?? null,
});
export interface Place {
  country?: string | null;
  region?: string | null; // "australia_nz": semester 1 starts in february there
}

export type Pick =
  // sure: the school's own page says so (false when the note says a third party, "unconfirmed", "assumed")
  // otherStart: the programme doesn't start in the applicant's term; this is for the start it does have
  // award: it's a scholarship's own date, the only kind on file; not the application's
  | { state: "open"; date: string; round: string; funding: boolean; award: boolean; sure: boolean; start: string | null; otherStart: boolean }
  // every date that applied to them has passed. later: the same programme's next start, if its date is out
  | { state: "closed"; date: string; round: string; later: { date: string; round: string; start: string | null } | null }
  // the school takes applications until places run out, or hasn't printed a date we could confirm
  | { state: "rolling" }
  // the programme's dates so far are for a start before the one they want: next cycle's aren't printed yet. like: this
  // cycle's, as a guide to when it will be
  | { state: "not_out"; like: { date: string; round: string } }
  | { state: "unknown" };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
// "2027-05-31", or the end of a window printed as "2027-04-01 to 2027-05-31"
const dayOf = (r: Round): string => {
  const t = (r.date ?? "").trim();
  if (ISO.test(t)) return t;
  return /^\d{4}-\d{2}-\d{2} ?(?:to|-|–|until) ?(\d{4}-\d{2}-\d{2})$/i.exec(t)?.[1] ?? "";
};
const tidy = (s: string | null | undefined) => (s ?? "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
const bare = (s: string) => s.replace(/\([^)]*\)/g, " ").replace(/\([^)]*$/, " ").replace(/\s+/g, " ").trim();

// ---- what a row is ----

// dates that come after, before or beside the application itself
const NEVER = /\b(deposit|payment|invoice|notif\w*|results?|reply|commit(ment)?|interviews?|orientation|classes|fafsa|cadaa|css profile|i-20|(guaranteed )?(residence|housing) (application|deadline|offers?)|open event|info(rmation)? session|selection day|supervisor[- ]finding|requirements complete|prerequisites?( \w+){0,3} (completed?|done|by)|(interest[- ]in[- ])?enrol?l?ment confirmation|(studentship|scholarship|award|place|offer)s? (awarded|announced|made)|deferral|fee[- ]waivers?|project start|(programme|program|course|semester) starts?|profile sharing|review begins|decisions (out|released|sent|by)|enrol?ment (acceptance|start|confirmation)|offers? (response|sent|accept\w*)|accept (the )?offer|(award|scholarship|offer|enrol?ment)s? acceptance|acceptance deadline|confirmation statement|application fee)\b|^decisions?$|\benrol?l?ment$|\bdecisions$/i;
const OPENS = /\bopen(s|ing)?\b/i;
const PAPERS = /\b(transcripts?|documents?|materials?|referees?|references?|recommendations?|letters|english[- ](certificate|proficiency|test)|supplemental (application|materials?|forms?)|supplements?|financial aid forms?|test results?|graduation letter)\b/i;
const APPLY = /\b(applications?|apply|admission)\b.*\b(deadline|due|clos\w+|window|by)\b|\bdeadline (for|to) appl|\ball (application |the )?materials\b/i;
const MONEY = /\b(scholarships?|fellowships?|grants?|awards?|funding|bursar\w+|assistantships?|studentships?|hkpfs|gates cambridge|knight-hennessy|questbridge|merit|(?:graduate |student |financial )?support scheme)\b/i;
// a separate form of its own, not "apply by this date to be considered for a scholarship"
const OWN_FORM = /\b(separate (application|form|step)|scholarship application|entrance scholarship|supplemental)\b/i;
const BINDING = /\b(early decision|ed ?(i{1,2}|1|2)\b|restrictive early|single[- ]choice early)/i;

// "Non-EU application fee payment deadline": the fee is paid with the application, so it stands in for the application's
// own date when that isn't on file
const FEE = /\bapplication fee\b/i;

type Kind = "apply" | "money" | "fee" | "no";
function kindOf(r: Round): Kind {
  const full = tidy(r.round);
  const name = bare(full) || full;
  if (FEE.test(name)) return /waiver/i.test(name) ? "no" : "fee";
  if (NEVER.test(name)) return "no";
  // "window opens 2026-11-01" beside a later date is the round itself, with its opening day in the name
  const opened = /\bopen(s|ed|ing)?\b\D{0,12}(20\d\d-\d\d-\d\d)/i.exec(full)?.[2];
  if (OPENS.test(name) && !/\b(deadline|clos\w+|due)\b/i.test(name) && (!opened || opened === dayOf(r))) return "no";
  if (/\b(milestone, not a deadline|not an? (application|admissions?) (deadline|round)|opening date only|information event|^(official |approximate )?(intake|start|commencement|programme start|uac start) date)\b/i.test(tidy(r.notes))) return "no";
  if (PAPERS.test(name) && !APPLY.test(name)) return "no";
  if (MONEY.test(name)) return !APPLY.test(name) || OWN_FORM.test(`${full} ${tidy(r.notes)}`) || /\b(scholarships?|awards?|fellowships?|grants?|bursar\w+) (application|deadline)/i.test(name) ? "money" : "apply";
  return "apply";
}

// ---- who a row is for ----

const NO_VISA = /\b(don['’]?t|do not|does not|not) (need|require|requiring) a (student |uk |study )*visa\b/i;
const INTL = /\b(international|overseas|foreign|f-?1|visa|study permit|non-? ?(eu|eea|efta|us|u\.s\.|uk|eea|canadian|swiss|dutch|irish|nordic|finnish|resident|residents|domestic|jupas)|outside (the )?(eu|eea|uk|us))\b/i;
const HOME = /(?<!non[- ])\b(domestic|onshore|home (students?|applicants?|fees?)|local (students?|applicants?)|(canadian|uk|us|u\.s\.|irish|swiss|dutch|australian|american|german|french|eu|eea|efta|european|nordic|jupas|part-time)( ?\/ ?(eu|eea|efta|swiss|us|irish))*( (citizens?|students?|applicants?|deadline|round|bachelor\S*|university|route|residents?|only))|permanent residents|eu ?\/ ?(eea|efta)\S*|jupas)\b/i;
const HOME_NOTE = /(^|[.;:] ?)(this (round|date|window) is )?(only )?(for |open to |applies to )?(domestic|home|eu|eea|irish|swiss|uk|us|canadian|dutch|local)( ?\/ ?\w+)*( (route|round|students?|applicants?|citizens?|bachelor\S*)){0,2}( and permanent residents)?[- ]only\b|\bis for swiss bachelor|\bnot (open|available|applicable) (to|for) (international|overseas|f-?1|non-)/i;
const NOT_THEM = /\bnot (applicable|open|relevant) (to|for) (her|him|them|you)\b|\bnot (applicable|relevant|usable|open)( (to|by|for))? (the|this) (international )?applicant\b|\bnot (the|this|for this) applicant['’]?s?\b|\bnot (the )?applicant['’]s\b|(^|[.;:] ?)applies to [^.;]{3,70} only\b|\bdoes not apply to the\b|\bhistorical pattern\b|\bfor reference only\b/i;
const ADVICE = /\b(advisory|advised|recommended|recommends?|preferred|suggested|encouraged)\b/i;
const BOTH = /\b(canadian|domestic|home|local|uk|us|eu|eea|irish) ?(and|&|\/|or|,) ?(non-|international|overseas)|\b(international|overseas|non-\w+) ?(and|&|\/|or|,) ?(canadian|domestic|home|local|uk|us|eu|irish)\b|\ball (applicants|programs including international)/i;

// deakin prints a closing date per region: "Trimester 1 2027 - Thailand and Laos"
const REGIONS: [RegExp, RegExp][] = [
  [/\bafrica\b/i, /^(nigeri|ghan|keny|ethiop|egypt|ugand|tanzan|rwand|zambi|zimbab|camero|senegal|ivor|côte|cote|malaw|south afric|morocc|tunis|algeri|sudan|sierra|liberi|gambi|benin|togo|botswan|namibi|mozamb|angol|burund|somal|eritre|mali|niger|burkin|guinea|congo|gabon|madagas|mauri)/i],
  [/\bmiddle east\b/i, /^(egypt|jordan|leban|syri|iraq|iran|saudi|yemen|oman|qatar|bahrain|kuwait|united arab|emirat|palestin|turk|türk)/i],
  [/\blatin america\b/i, /^(mexic|brazil|argentin|colombi|peru|chile|venezuel|ecuador|bolivi|paraguay|urugua|guatemal|hondur|nicaragu|costa ric|panam|cuba|dominic|el salvador|salvador)/i],
];
const NATIONS = ["sri lanka", "pakistan", "india", "bangladesh", "nepal", "thailand", "laos", "vietnam", "cambodia", "china", "indonesia", "malaysia", "philippines", "nigeria", "ghana", "kenya", "ethiopia", "egypt", "iran", "brazil", "mexico", "colombia"];
// a round printed for named countries or regions, and theirs isn't one of them. unknown citizenship: not for them to assume
function forOthers(name: string, who: Applicant): boolean {
  const tail = /(?: [-–:] |\bfor (?:applicants|students|citizens) (?:from|of) |\bapplicants from )([^()]*)$/i.exec(name)?.[1];
  if (!tail || /\b(except|excluding|all|other)\b/i.test(tail)) return false;
  const nations = NATIONS.filter((n) => tail.toLowerCase().includes(n));
  const regions = REGIONS.filter(([label]) => label.test(tail));
  if (!nations.length && !regions.length) return false;
  const mine = [who.citizenship, who.otherCitizenship].map(nation).filter(Boolean);
  return !mine.some((m) => nations.some((n) => sameCountry(m, n)) || regions.some(([, people]) => people.test(m)));
}

type Audience = "any" | "intl" | "home" | "not_them";
function audienceOf(r: Round): Audience {
  const name = tidy(r.round);
  const notes = tidy(r.notes);
  if (NO_VISA.test(name)) return "home";
  if (BOTH.test(name)) return "any";
  const intl = INTL.test(name);
  const home = HOME.test(name);
  if (intl && home) return "any"; // "international and domestic"
  if (intl) return "intl";
  if (home || HOME_NOTE.test(notes)) return "home";
  if (NOT_THEM.test(`${name}. ${notes}`)) return "not_them";
  return "any";
}

const EUROPE = /^(austria|belgium|bulgaria|croatia|cyprus|czech|denmark|estonia|finland|france|germany|greece|hungary|iceland|ireland|ital|latvia|liechtenstein|lithuania|luxembourg|malta|netherlands|norway|poland|portugal|romania|slovak|sloveni|spain|sweden|swit)/i;
const CITIZENS: [RegExp, string][] = [
  [/^(american|usa?$|u\.s|united states)/i, "united states"],
  [/^(british|uk$|united kingdom|england|scotland|wales)/i, "united kingdom"],
  [/^canad/i, "canada"],
  [/^austral/i, "australia"],
  [/^new zea/i, "new zealand"],
  [/^irish|^ireland/i, "ireland"],
  [/^dutch|^(the )?netherlands/i, "netherlands"],
  [/^german/i, "germany"],
  [/^french|^france/i, "france"],
  [/^swiss|^switz/i, "switzerland"],
  [/^span/i, "spain"],
  [/^swed/i, "sweden"],
  [/^danish|^denmark/i, "denmark"],
  [/^polish|^poland/i, "poland"],
  [/^portug/i, "portugal"],
  [/^greek|^greece/i, "greece"],
  [/^finn?/i, "finland"],
  [/^belgi/i, "belgium"],
];
const nation = (s: string | null | undefined) => {
  const t = (s ?? "").trim().toLowerCase();
  return t ? (CITIZENS.find(([re]) => re.test(t))?.[1] ?? t) : "";
};
// "ethiopian" and "ethiopia" are the same place. austria and australia, or niger and nigeria, aren't (an australian was
// given an austrian school's date for EU citizens, 22 dec 2026)
const EXACT = /^(united|south|north|new|austri|austral|nigeri|niger$|nigerien|guinea|congo|domini)/;
const plain = (c: string) => c.replace(/^(austria)n$/, "$1").replace(/^(nigeria)n$/, "$1").replace(/^nigerien$/, "niger");
function sameCountry(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)];
  if (x === y) return true;
  if (EXACT.test(x) || EXACT.test(y)) return false;
  const n = Math.min(5, x.length, y.length);
  return n >= 4 && x.slice(0, n) === y.slice(0, n);
}
// true unless we know they hold the passport of the country (or, in the EU, of another EU country)
export function fromAbroad(a: Applicant, place: Place): boolean {
  const there = nation(place.country);
  return ![a.citizenship, a.otherCitizenship].some((c) => {
    const n = nation(c);
    if (!n || !there) return false;
    return sameCountry(n, there) || (EUROPE.test(n) && EUROPE.test(there));
  });
}

// ---- which start a row is for ----

type Start = { y: number; m: number };
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;
const monthNo = (s: string) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3))) + 1;
const SEASON = /\b(fall|autumn|automne|michaelmas|spring|printemps|lent|summer|winter|ws|ss|semester (?:1|2|one|two)|term (?:1|2|3)|trimester (?:1|2|3)|first semester|second semester)\b/i;

function seasonMonth(s: string, text: string, south: boolean): number {
  const w = s.toLowerCase();
  if (/fall|autumn|automne|ws/.test(w)) return 9;
  if (/michaelmas/.test(w)) return 10;
  if (/spring|printemps|lent/.test(w)) return 1;
  if (w === "ss") return 4;
  if (w === "summer") return /semester/i.test(text) ? 4 : 6;
  // europe's winter semester and canada's "Winter Session 2027W" start in the autumn; a plain "Winter 2027" in january
  if (w === "winter") return /winter (semester|session)|20\d\d ?\/ ?(20)?\d\d/i.test(text) ? 9 : 1;
  if (/term 3|trimester 3/.test(w)) return 9;
  if (/term 2|trimester 2/.test(w)) return south ? 6 : 1;
  if (/2|two|second/.test(w)) return south ? 7 : 1;
  return south ? 2 : 9; // semester 1, term 1
}

// "Fall 2027", "2027-09 (fall)", "WS 2027/28", "Semester 2 2027 (Jul)", "September 2027 start", "MSF Spring intake"
function startIn(raw: string, due: string | null, south: boolean, monthFirst = false): Start | null {
  const text = tidy(raw);
  if (!text || /not (stated|found|confirmed)|unknown|unresolved/i.test(text.split(/[;(]/)[0])) return null;
  const iso = /\b(20\d\d)-(0[1-9]|1[0-2])\b(?!-\d\d-)/.exec(text);
  if (iso) return { y: Number(iso[1]), m: Number(iso[2]) };
  // "July 2027 (mid-year, winter intake)": the month and year printed together say it best
  const both = monthFirst ? new RegExp(`${MONTH.source}\\.?,? (20\\d\\d)\\b`, "i").exec(text) : null;
  if (both) return { y: Number(both[2]), m: monthNo(both[1]) };
  const w = /\b(20\d\d)W\b/.exec(text);
  if (w) return { y: Number(w[1]), m: 9 };
  const year = /\b(20\d\d)\b/.exec(text);
  const season = SEASON.exec(text);
  const month = MONTH.exec(text);
  const m = season ? seasonMonth(season[1], text, south) : month ? monthNo(month[1]) : year && /\b20\d\d ?[/-] ?(20)?\d\d\b/.test(text) ? (south ? 2 : 9) : 0;
  if (!m) return null;
  if (year) return { y: Number(year[1]), m };
  // no year printed: the first one after the date itself
  if (!due) return null;
  const [dy, dm] = [Number(due.slice(0, 4)), Number(due.slice(5, 7))];
  return { y: m >= dm ? dy : dy + 1, m };
}

// a round called just "Winter" or "Spring" is a start when the list has a "Fall" beside it, else it's the season the
// round falls in (bocconi's winter and spring rounds are both for september)
const BARE = /^(spring|summer|winter|fall|autumn)$/i;
function startOf(r: Round, south: boolean, siblings: Round[]): Start | null {
  const due = dayOf(r) || null;
  const own = startIn(tidy(r.intake), due, south, true);
  if (own) return own;
  const name = tidy(r.round).replace(/\b20\d\d-\d\d-\d\d\b/g, " ");
  if (BARE.test(bare(name)) && !siblings.some((x) => /^(fall|autumn)$/i.test(bare(tidy(x.round))))) return null;
  // in a round's name a month is a start only when the name says so ("September 2027 start"), else it's the deadline
  return SEASON.test(name) || /\b(start|starts|intake|entry|admission|cohort)\b/i.test(name) ? startIn(name, due, south, new RegExp(`${MONTH.source}\\.?,? 20\\d\\d (start|intake|entry|admission|cohort)`, "i").test(name)) : null;
}

const index = (s: Start) => s.y * 12 + s.m;
const label = (s: Start | null) => (s ? `${MONTHS[s.m - 1][0].toUpperCase()}${MONTHS[s.m - 1].slice(1)} ${s.y}` : null);

// the months a wanted term covers. no term given: the coming autumn, which is when most programmes start
function wanted(term: string | null | undefined, today: string): { from: number; to: number; given: boolean } {
  const s = startIn(tidy(term), null, false);
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const at = s ?? { y: m >= 5 ? y + 1 : y, m: 9 };
  const i = index(at);
  // "Fall": july (australia's second semester) to november. "Spring" and "January": december to april
  const [from, to] = at.m >= 8 && at.m <= 11 ? [index({ y: at.y, m: 7 }), index({ y: at.y, m: 11 })] : at.m <= 3 ? [index({ y: at.y, m: 1 }) - 1, index({ y: at.y, m: 4 })] : [i - 1, i + 1];
  return { from, to, given: !!s };
}

// ---- the choice ----

const UNSURE = /\b(unconfirmed|not (independently |officially )?confirmed|unverified|not verified|third[- ]party|aggregator|secondary source|(an)?other (source|site)s? (say|give|list)\w*|per (an)?other source|alternate (primary )?(date|deadline)|not officially|not official|listing|educations\.com|poets ?& ?quants|step not labelled|column label unclear|assumed|estimated|sources? conflict|collegedunia|shiksha|yocket|mastersportal)\b/i;
const EARLY = /\b(priority|early([- ]bird)?|scholarships?|awards?|funding|first|round 1|r1|assistantships?|encouraged|advised)\b/i;
// an early round that's the only one open to them ("mandatory for applicants with a non-Swiss bachelor's")
const MUST = /\b(mandatory|compulsory|only (window|round) open to)\b/i;
// last year's page, kept by the research as a guide
const STALE = /\b(stale|previous cycle|last cycle|historical|past cycle|\d{4} (page|document))\b/i;

type Opts = { minDays?: number }; // how many days off a date has to be to count as open (0: today still does)

export const pickDeadline = (rounds: Round[] | null | undefined, today: string, who: Applicant = {}, place: Place = {}, opts: Opts = {}): Pick => read(rounds, today, who, place, opts).pick;
// every date they could apply by, past ones included, soonest first: what a public page lists
export const usableDates = (rounds: Round[] | null | undefined, today: string, who: Applicant = {}, place: Place = {}): string[] => read(rounds, today, who, place, {}).dates;

function read(rounds: Round[] | null | undefined, today: string, who: Applicant, place: Place, opts: Opts): { pick: Pick; dates: string[] } {
  const south = place.region === "australia_nz" || /^(australia|new zealand)/i.test(place.country ?? "");
  const abroad = fromAbroad(who, place);
  const rows = (rounds ?? [])
    .map((r) => ({ r, date: dayOf(r), name: tidy(r.round).slice(0, 80), kind: kindOf(r), aud: forOthers(tidy(r.round), who) ? ("not_them" as const) : audienceOf(r), start: startOf(r, south, rounds ?? []), sure: !UNSURE.test(`${tidy(r.round)} ${tidy(r.notes)}`) }))
    .filter((x) => x.kind !== "no" && x.date);
  const text = (rounds ?? []).map((r) => `${tidy(r.round)} ${tidy(r.notes)}`).join(" ");
  let dates: string[] = [];
  const out = (pick: Pick) => ({ pick, dates });
  const undated = () => out(/\brolling\b/i.test(text) ? { state: "rolling" } : { state: "unknown" });

  // rows for somebody else are never theirs, even when nothing else is left
  let mine = rows.filter((x) => x.aud !== (abroad ? "home" : "intl"));
  if (!abroad && !mine.length) mine = rows; // only the (earlier) date for people from abroad is on file: safe for them
  const old = new Date(Date.parse(`${today}T00:00:00Z`) - 300 * 86_400_000).toISOString().slice(0, 10);
  for (const ok of [(x: (typeof rows)[number]) => x.aud !== "not_them", (x: (typeof rows)[number]) => x.date >= old && !STALE.test(`${x.name} ${/^\W*(stale|historical|previous|last)\b[^.]*/i.exec(tidy(x.r.notes))?.[0] ?? ""}`), (x: (typeof rows)[number]) => x.kind !== "fee"]) {
    const kept = mine.filter(ok);
    if (kept.length) mine = kept;
  }
  if (!mine.length) return undated();

  // the start they want. a programme that only starts at another time is picked for the start it has
  const w = wanted(who.term, today);
  const inTerm = (x: { start: Start | null }) => !!x.start && index(x.start) >= w.from && index(x.start) <= w.to;
  const theirs = mine.filter((x) => inTerm(x) || !x.start);
  const others = mine.filter((x) => x.start && !inTerm(x));
  const min = new Date(Date.parse(`${today}T00:00:00Z`) + (opts.minDays ?? 0) * 86_400_000).toISOString().slice(0, 10);

  const choose = (pool: typeof mine) => {
    let p = pool;
    // rows for people from abroad set the limit: a later general date isn't theirs (unless the earlier one was only a
    // priority round or advice)
    if (abroad) {
      const limits = p.filter((x) => x.aud === "intl" && x.kind === "apply" && x.r.funding_priority !== "yes" && !EARLY.test(x.name) && !ADVICE.test(`${x.name} ${tidy(x.r.notes)}`));
      const last = limits.map((x) => x.date).sort().pop();
      if (last) p = p.filter((x) => x.aud === "intl" || x.date <= last);
    }
    // a binding early round commits them to enrol: only when the school has no other
    const free = p.filter((x) => !BINDING.test(x.name));
    if (free.some((x) => x.kind === "apply")) p = free;
    const apply = p.filter((x) => x.kind === "apply");
    if (apply.length) {
      // a scholarship date after the last application date is a separate step, not a later deadline
      const end = apply.map((x) => x.date).sort().pop()!;
      p = p.filter((x) => x.kind === "apply" || x.date <= end);
    }
    const open = p.filter((x) => x.date >= min).sort((a, b) => a.date.localeCompare(b.date));
    // a round named "Unconfirmed secondary date" gives way to a confirmed one. otherwise the earlier date wins even when
    // its notes are less sure: early is safe, late isn't. an award's own form somebody else reported isn't a deadline
    const solid = open.filter((x) => !UNSURE.test(x.name) && (x.kind !== "money" || x.sure));
    const from = solid.length ? solid : open;
    // among real rounds, the one that's considered for funding comes first. an award with a form of its own never
    // replaces an application date before it (ontario tech's leadership award, dalhousie's entrance awards)
    const hit = from.find((x) => x.kind === "apply" && x.r.funding_priority === "yes") ?? from[0] ?? null;
    // only a scholarship or early round is on file and it has passed: the final date isn't known, which isn't "closed"
    const final = p.filter((x) => (x.kind !== "money" && !(EARLY.test(x.name) && !/\b(final|regular)\b/i.test(x.name))) || MUST.test(`${x.name} ${tidy(x.r.notes)}`));
    return { hit, last: [...final].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null, early: p.length > 0 && !final.length, p };
  };

  const main = theirs.length ? choose(theirs) : { hit: null, last: null as (typeof mine)[number] | null, early: false, p: [] as typeof mine };
  dates = [...new Set([...main.p, ...(others.length ? choose(others).p : [])].map((x) => x.date))].sort();
  const nextStart = () => {
    // starts after the one they wanted first, then the soonest of the rest
    const later = others.filter((x) => index(x.start!) > w.to);
    return choose(later).hit ?? choose(others).hit;
  };
  if (main.hit) return out({ state: "open", date: main.hit.date, round: main.hit.name, funding: main.hit.r.funding_priority === "yes" || main.hit.kind === "money", award: main.hit.kind === "money", sure: main.hit.sure, start: label(main.hit.start), otherStart: false });
  // every date on file is for the same season a year or more before the one they want: too early to be theirs
  const before = !theirs.length && w.given && others.every((x) => index(x.start!) < w.from - 6);
  if (before) {
    const guide = choose(others.filter((x) => (index(x.start!) - w.from + 120) % 12 <= 4)).hit ?? choose(others).hit ?? choose(others).last;
    if (guide) return out({ state: "not_out", like: { date: guide.date, round: guide.name } });
  }
  const next = others.length ? nextStart() : null;
  if (main.early && !next) return undated();
  if (!main.last) {
    if (next) return out({ state: "open", date: next.date, round: next.name, funding: next.r.funding_priority === "yes" || next.kind === "money", award: next.kind === "money", sure: next.sure, start: label(next.start), otherStart: w.given });
    // politecnico di milano: only the early-bird window is on file, and it has passed. the main calls' dates aren't known
    if (others.length && choose(others).early) return undated();
    const last = choose(others).last ?? [...mine].sort((a, b) => b.date.localeCompare(a.date))[0];
    return out({ state: "closed", date: last.date, round: last.name, later: null });
  }
  if (/\brolling\b/i.test(`${main.last.name} ${tidy(main.last.r.notes)}`) && !/\bno rolling\b/i.test(text)) return out({ state: "rolling" });
  return out({ state: "closed", date: main.last.date, round: main.last.name, later: next ? { date: next.date, round: next.name, start: label(next.start) } : null });
}

// ---- how far a date on file can be trusted, for telling someone the day (the message with their best matches) ----

// the picker's UNSURE is wide on purpose: any mention of another site counts against moving a date later. to say a day out
// loud, a note that the school's own page has it is enough, and so is a page that prints the day without the year
const YEAR_ONLY = /\b(?:the )?year (?:is |was )?(?:not (?:shown|stated|printed|given)|assumed|inferred)[^.;]*|\b(?:date )?assumed (?:for |from )?(?:the )?(?:fall|autumn|spring|winter)?[- ]?20\d\d(?:[-/]\d\d)?[- ](?:entry |intake )?cycle\b/gi;
const OWN_PAGE = /\b(?:per|from|on|in) (?:the |its |an? )?official\b|\bofficial (?:[\w'’-]+ ){0,4}(?:page|site|website|calendar|table|portal)\b|\b(?:programme|program|department|admissions?|graduate school)(?:'s)? (?:page|site|website|lists|says|gives)\b|\bDAAD\b/i;
const DOUBTED = /\b(?:unconfirmed|not (?:independently |officially )?confirmed|unverified|not verified|unofficial|not (?:found|listed) on (?:an |any |the )?(?:official|school)|inferred|estimated|probably)\b/i;
const confirmed = (r: Round): boolean => {
  const said = `${tidy(r.round)}. ${tidy(r.notes)}`.replace(YEAR_ONLY, "");
  return !UNSURE.test(said) || (OWN_PAGE.test(said) && !DOUBTED.test(said));
};
// sure: a row for that day the school stands behind. form: the day is only its scholarships', not the application's.
// some: the listing says others apply on another day (half of germany's courses), so it may not be theirs, and isn't sure.
// null: no row has it (a date the applicant gave us, or one that's gone from the school's list)
const OTHERS = /\b(?:other|different|earlier|separate) (?:deadlines?|dates?) appl(?:y|ies) (?:for|to) (?:some|other|certain)\b/i;
export function standing(rounds: Round[] | null | undefined, date: string | null | undefined): { sure: boolean; form: boolean; some?: boolean } | null {
  const rows = date ? (rounds ?? []).filter((r) => dayOf(r) === date) : [];
  if (!rows.length) return null;
  const kinds = rows.map(kindOf);
  const some = rows.every((r) => OTHERS.test(tidy(r.notes)));
  return { sure: !some && rows.some(confirmed), form: kinds.includes("money") && !kinds.includes("apply") && !kinds.includes("fee"), ...(some ? { some } : {}) };
}

// what an application row stores: the open date, or the last one that applied (so it reads as passed), or nothing
export const dateOf = (p: Pick): string | null => (p.state === "open" || p.state === "closed" ? p.date : null);

export const daysTo = (date: string, today: string): number => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

// ---- what an application's stored date should become (lib/deadline-check, every night) ----

export type Redate = { date: string | null; why: "next_round" | "corrected" | "closed" | "removed" | "found" };

// current: the date on the application. byHand: a date the applicant gave us ("the school says it's still open").
// null: leave it as it is
export function redate(current: string | null, pick: Pick, today: string, opts: { hasDates: boolean; byHand?: string | null }): Redate | null {
  // theirs stands until it passes
  if (opts.byHand && opts.byHand >= today && current === opts.byHand) return null;
  if (pick.state === "open") {
    if (current === pick.date) return null;
    // late is worse than early: a date moves later only on a real application round, and while the one they have is
    // still ahead, only when the school's own page says so
    if (current && pick.date > current && (pick.award || (current >= today && !pick.sure))) return null;
    return { date: pick.date, why: !current ? "found" : current < today ? "next_round" : "corrected" };
  }
  if (pick.state === "closed") {
    // they've chosen the programme's next start: its date stays
    if (current === pick.date || (pick.later && current === pick.later.date)) return null;
    return { date: pick.date, why: "closed" };
  }
  // no date we can stand behind. with nothing on file either way, whatever was there came from somewhere else: keep it
  return current && opts.hasDates ? { date: null, why: "removed" } : null;
}

const pretty = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// "University of Toronto's deadline for your start passed on 15 November 2026."
export const closedLine = (school: string, c: { date: string; later: { date: string; start: string | null } | null }): string =>
  `${school}'s deadline for your start passed on ${pretty(c.date)}.${c.later ? ` Its next start${c.later.start ? `, ${c.later.start},` : ""} takes applications until ${pretty(c.later.date)}.` : ""}`;

// how close a signed application is to its deadline, for the reminders at 14, 7, 3 and 1 days
export const signedBucket = (days: number): "14" | "7" | "3" | "1" | null => (days < 0 || days > 14 ? null : days <= 1 ? "1" : days <= 3 ? "3" : days <= 7 ? "7" : "14");
