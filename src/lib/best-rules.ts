// the two programmes and the two scholarships a student should start with, and how the email and the WhatsApp message
// say it (founder, 28 dec 2026: "the top 2 schools and scholarships they qualify for", asking them to log in and act).
// facts only: what's on file about each one, its real closing date, and what we couldn't check. pure, so it's tested.
import type { Band } from "@/lib/chance-words";
import type { Block } from "@/lib/email-layout";
import { shortName } from "@/lib/school-name";

// sure false: the school's own page hasn't confirmed the date. form: the date is only its scholarships'. some: others
// apply on another day (lib/deadline standing). moved: we've just read this day on the school's page, and their list
// still shows another one (lib/checked-dates)
export type BestProgramme = { id: string | null; name: string; school: string; country: string | null; deadline: string | null; sure?: boolean; form?: boolean; some?: boolean; moved?: boolean; free?: boolean; band: Band | null; funding: string | null };
export type BestAward = { id: string; name: string; sponsor: string | null; at?: string | null; where?: string | null; deadline: string | null; opens: string | null; place?: string | null; full: boolean; amountUsd: number | null; off?: number | null; pays?: string | null; headsUp?: string | null; shut?: boolean; covers: string[]; who: string | null; score: number; needs?: string | null; only?: string | null; nominated?: boolean; anytime?: boolean; automatic?: boolean; outside?: string | null };
export type Best = {
  first: string | null;
  programmes: BestProgramme[];
  awards: BestAward[];
  setup: boolean; // no level or no regions yet: they answer two questions before there's anything to match
  subject?: boolean; // no programme to show, and they never said what they want to study: we ask
  doubt?: { title: string; text: string } | null; // the level they asked for doesn't fit the degree they hold (lib/level-check)
};

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const daysTo = (iso: string, today: string) => Math.round((at(iso) - at(today)) / DAY);
const date = (iso: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) => new Date(at(iso)).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const short = (iso: string) => date(iso, { day: "numeric", month: "short" });
const same = (a: string | null, b: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n - 1).replace(/[\s,;:(-]+\S*$/, "")}…`;
};

// one that closes within two weeks needs references and papers in days: with two that suit equally, the one with more
// time goes first (the other is still in their list, with its date)
const RUSH_DAYS = 14;
const rushed = (day: string | null, today: string) => !!day && daysTo(day, today) < RUSH_DAYS;

// how likely it is for them (lib/chance). one we can't judge yet counts as an ordinary match: below a possible one, above an
// ambitious one
const LIKELY: Record<Band, number> = { likely: 90, possible: 72, ambitious: 45 };
const likelihood = (band: Band | null) => (band ? LIKELY[band] : 60);

// the first two worth starting: still open for at least a few days, the likeliest first (between two that are equally
// likely, the list's own order counts), one with a closing date the school confirms ahead of one without, and two
// different schools
export function pickProgrammes(rows: BestProgramme[], today: string, n = 2): BestProgramme[] {
  const left = (r: BestProgramme) => (r.deadline ? daysTo(r.deadline, today) : null);
  const open = rows.filter((r) => left(r) === null || left(r)! >= 4);
  const worth = (r: BestProgramme) => likelihood(r.band) + (r.free ? 6 : 0) + (left(r) === null ? 0 : r.sure === false || r.form ? 3 : left(r)! <= 120 ? 12 : 6) - (rushed(r.deadline, today) ? 15 : 0);
  const ranked = open.map((r, i) => ({ r, i })).sort((a, b) => worth(b.r) - worth(a.r) || a.i - b.i).map((x) => x.r);
  const out: BestProgramme[] = [];
  // "TU Delft" and "Delft University of Technology" are one school
  for (const r of ranked) if (out.length < n && !out.some((o) => same(shortName(o.school), shortName(r.school)))) out.push(r);
  for (const r of ranked) if (out.length < n && !out.includes(r)) out.push(r);
  return out;
}

// the day they have to work to. some awards want the place itself applied for first, and that day comes before their own
const placeFirst = (a: Pick<BestAward, "place" | "deadline">) => !!a.place && (!a.deadline || a.place < a.deadline);
const firstDay = (a: Pick<BestAward, "place" | "deadline">) => (placeFirst(a) ? a.place! : a.deadline);

// two scholarships they can do something about: a date to work to (or none needed, because applications are always
// open) before one whose date isn't out yet, where they want to study before anywhere else, the better match first, one
// with time to apply before one that closes within two weeks, and never two from the same funder, or two that can't both
// be had
export function pickAwards(rows: BestAward[], today: string, n = 2): BestAward[] {
  // shut: its application site is offline for now, so there's nothing they could do about it today
  const open = rows.filter((r) => !r.shut && (!firstDay(r) || daysTo(firstDay(r)!, today) >= 6));
  const worth = (r: BestAward) => r.score + (firstDay(r) ? 3 : r.anytime ? 2 : -2) + (r.full ? 1 : 0) - (r.outside ? 6 : 0) - (rushed(firstDay(r), today) ? 4 : 0);
  const ranked = [...open].sort((a, b) => worth(b) - worth(a) || (firstDay(a) ?? "9").localeCompare(firstDay(b) ?? "9") || a.name.localeCompare(b.name));
  const out: BestAward[] = [];
  // sweden's all want their own university ranked first, and only one can be: never two of those
  const clash = (o: BestAward, r: BestAward) => same(o.sponsor, r.sponsor) || (placeFirst(o) && placeFirst(r) && o.place === r.place);
  // one of each kind when both are there: a scholarship to compete for, and a lower fee that's theirs with a place. never
  // two such fees, and none in a part of the world they didn't choose, because it doesn't pay for living there
  const certain = ranked.find((r) => r.pays && !r.outside);
  for (const r of ranked) if (!r.pays && out.length < (certain && n > 1 ? n - 1 : n) && !out.some((o) => clash(o, r))) out.push(r);
  if (certain && out.length < n) out.push(certain);
  return out;
}

const COVERS: Record<string, string> = { tuition: "tuition", stipend: "a living allowance", living: "living costs", travel: "travel", insurance: "health insurance", housing: "housing" };
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// "Full funding: tuition, a living allowance and travel. For citizens of Ethiopia and other countries."
export function awardLine(a: BestAward): string {
  // the biggest cost first: a record lists them by the alphabet, and cutting that at four once left the tuition out
  const covers = Object.keys(COVERS).filter((c) => a.covers.includes(c)).map((c) => COVERS[c]).slice(0, 4);
  const money = a.full ? `Full funding${covers.length ? `: ${list(covers)}` : ""}.` : a.pays ? `You'd pay ${a.pays}.` : a.off === 100 ? `Can pay the whole tuition fee${a.covers.includes("stipend") ? " and a monthly allowance" : ""}.` : a.amountUsd ? `Worth about $${(Math.round(a.amountUsd / 100) * 100).toLocaleString("en-US")}.` : a.off ? `Takes up to ${a.off}% off tuition.` : covers.length ? `Goes towards ${list(covers)}.` : "";
  return [
    money,
    a.who,
    a.only ? `It's only for ${a.only}.` : "",
    a.needs ? `It ${a.needs.startsWith("at least") ? "asks for" : "has"} ${a.needs}.` : "",
    placeFirst(a) ? `Apply for the place itself by ${date(a.place!)}${a.deadline ? `, then for the scholarship ${a.opens && a.opens > a.place! ? `from ${date(a.opens)} to` : "by"} ${date(a.deadline)}` : ""}.` : "",
    a.nominated ? "Your own country has to nominate you too, and it can close earlier." : "",
    a.pays && !a.full ? `A place is all you need, but you'd still pay your own living costs.${a.deadline || a.anytime ? "" : " Each course closes on its own date."}` : a.automatic ? "It's decided from your application for a place, so there's no extra form." : "",
    a.outside ? `It's in ${a.outside}, outside the places you chose, but it pays for everything.` : "",
    a.headsUp ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}
// a date nobody has confirmed is said as one: the student checks it before planning around it
const caution = (p: BestProgramme) => (!p.deadline ? null : p.moved ? "That date is from the school's own page, so go by it even if your list still shows another" : p.form ? "That date is for its scholarships. The course itself can close on another day, so check both" : p.some ? "Other dates apply to some applicants, so check which one is yours first" : p.sure === false ? "We couldn't confirm that date on the school's own page, so check it first" : null);
export const programmeLine = (p: BestProgramme) => {
  const more = [p.funding, caution(p)].filter(Boolean);
  return [[p.school, p.country].filter(Boolean).join(", "), ...more].join(". ").concat(more.length ? "." : "");
};
const programmeWhen = (p: BestProgramme) => (!p.deadline ? "Check the date" : `${p.form ? "Funding" : p.sure === false ? "Likely" : "Closes"} ${short(p.deadline)}`);

// who gives it, unless its name already says so, the university it's for, and where: "Axel Adler Scholarship" tells
// nobody anything without "University of Gothenburg, Sweden"
const PLAIN = new Set("the and for all with university universities college school institute foundation trust fund government ministry department scholarship scholarships program programme programmes international national state states united republic federal global technology science sciences students education".split(" "));
const bare = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const within = (text: string, who: string) => {
  const cues = (bare(who).match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !PLAIN.has(w));
  return cues.length ? cues.every((w) => new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(bare(text))) : bare(text).includes(bare(who));
};
type Giver = Pick<BestAward, "name" | "sponsor" | "at">;
export function givenBy(a: Giver): { by: string | null; at: string | null } {
  const who = (a.sponsor ?? "").replace(/\s*\([^)]*\)/g, "").split(/,? (?:with|through|run by) |;/)[0].trim();
  const at = (a.at ?? "").replace(/\s*\([^)]*\)/g, "").trim();
  return { by: who && !within(a.name, who) ? clip(who, 90) : null, at: at && !within(`${a.name} ${who}`, at) ? clip(at, 70).replace(/^University of/, "the University of") : null };
}
export function whoAndWhere(a: Giver & Pick<BestAward, "where" | "outside">): string {
  const land = a.where?.replace(/^the /, "") ?? "";
  const { by, at } = givenBy(a);
  const known = !land || !!a.outside || bare(`${a.name} ${by ?? ""} ${at ?? ""}`).includes(bare(land));
  const said = [by, at && `at ${at}`, known ? null : land].filter(Boolean).join(", ");
  return said ? `${said.charAt(0).toUpperCase()}${said.slice(1)}${said.endsWith(".") ? "" : "."}` : "";
}

const when = (d: string | null, opens: string | null, today: string, a?: BestAward) => (a && placeFirst(a) ? `Apply by ${short(a.place!)}` : opens && opens > today ? `Opens ${short(opens)}` : d ? `Closes ${short(d)}` : a?.anytime ? (a.automatic ? "No extra form" : "Open all year") : a?.pays ? "Dates vary" : "Check the date");
type Next = { name: string; d: string; place: boolean; sure: boolean };
const soonest = (b: Pick<Best, "programmes" | "awards">): Next | null =>
  [...b.programmes.map((p) => ({ name: p.form ? `${p.school}'s scholarship round` : p.school, d: p.deadline, place: false, sure: p.sure !== false })), ...b.awards.map((a) => ({ name: a.name, d: firstDay(a), place: placeFirst(a), sure: true }))].filter((x): x is Next => !!x.d).sort((x, y) => x.d.localeCompare(y.d))[0] ?? null;
const needsPlace = (n: Next) => `${n.name} needs your application for the place itself by then. `;

const CHECKED = "We matched these on what we can check: your level, your field, where you want to study and the countries each one is open to. Every school and funder makes its own decision, so read its full rules before you apply.";

export function bestEmail(b: Best, today: string, site: string): { subject: string; preheader: string; headline: string; blocks: Block[]; footer: string } {
  const hi = b.first ? `${b.first}, ` : "";
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const next = soonest(b);
  const awards: Block[] = b.awards.length
    ? [
        { t: "heading", text: b.setup ? "Open now, whatever you choose to study" : b.awards.length === 1 ? "The scholarship" : "Scholarships" },
        {
          t: "rows",
          rows: b.awards.map((a) => ({
            title: a.name,
            sub: [whoAndWhere(a), awardLine(a), !placeFirst(a) && a.opens && a.opens > today && a.deadline ? `Closes ${date(a.deadline)}.` : ""].filter(Boolean).join(" "),
            right: when(a.deadline, a.opens, today, a),
            tone: firstDay(a) && daysTo(firstDay(a)!, today) <= 45 ? "signal" : "muted",
          })),
        },
      ]
    : [];
  if (b.setup) {
    return {
      subject: cap(`${hi}two answers and you'll see your matches`),
      preheader: "Tell us the level you want to study and where. It takes about two minutes.",
      headline: cap(`${hi}we can't match you until we know two things`),
      blocks: [
        { t: "p", text: "You joined Ivyward, but you haven't told us **the level you want to study** or **where**. Answer those two and you'll see programmes that fit you straight away, each with its deadline, fees and funding." },
        { t: "button", label: "Log in and answer", href: `${site}/onboarding` },
        ...awards,
        ...(next ? ([{ t: "note", title: next.place ? `Your first date is ${date(next.d)}` : `The first of these closes on ${date(next.d)}`, text: `${next.place ? needsPlace(next) : ""}That's ${daysTo(next.d, today)} days away, and most applications need transcripts and references first.` }] as Block[]) : []),
      ],
      footer: b.awards.length ? "Each funder makes its own decision, so read its full rules before you apply." : "Ivyward AI",
    };
  }
  const [p, a] = [b.programmes.length, b.awards.length];
  const name = (n: number, one: string, these: boolean) => (n === 1 ? `this ${one}` : `${these ? "these " : ""}two ${one}s`);
  const what = list([p ? name(p, "programme", true) : "", a ? name(a, "scholarship", p !== 2) : ""].filter(Boolean));
  const open = b.programmes[0]?.id ? `${site}/applications/${b.programmes[0].id}` : `${site}/shortlist`;
  return {
    subject: cap(`${hi}start with ${what}`),
    preheader: next ? `${next.place ? "Your first date is" : `The first one ${next.sure ? "closes" : "may close"} on`} ${date(next.d)}. Log in to see what each one asks for.` : "Log in to see what each one asks for.",
    headline: cap(`${hi}start with ${what}`),
    blocks: [
      { t: "p", text: `Out of everything Ivyward has checked on official pages, ${p + a === 1 ? "this fits" : "these fit"} you best right now.` },
      ...(p
        ? ([
            { t: "heading", text: p === 1 ? "The programme" : "Programmes" },
            {
              t: "rows",
              rows: b.programmes.map((x) => ({ title: x.name, sub: programmeLine(x), right: programmeWhen(x), tone: x.deadline && daysTo(x.deadline, today) <= 45 ? "signal" : "muted", ...(x.id ? { href: `${site}/applications/${x.id}` } : {}) })),
            },
          ] as Block[])
        : []),
      ...awards,
      ...(next ? ([{ t: "note", tone: daysTo(next.d, today) <= 45 ? "signal" : "plain", title: next.place ? `Your first date is ${date(next.d)}` : `${next.name} ${next.sure ? "closes" : "may close"} first, on ${date(next.d)}`, text: `${next.place ? needsPlace(next) : next.sure ? "" : "Check that date with the school today. "}That's ${daysTo(next.d, today)} days away. Transcripts, references and essays take longer than people expect, so start today.` }] as Block[]) : []),
      ...(b.doubt ? ([{ t: "note", tone: "plain", title: b.doubt.title, text: b.doubt.text }] as Block[]) : []),
      { t: "button", label: p ? "Log in and start" : "Log in and see them", href: p ? open : `${site}/shortlist?view=scholarships` },
      ...(p && a ? ([{ t: "button", label: "See all your scholarships", href: `${site}/shortlist?view=scholarships`, secondary: true }] as Block[]) : []),
      ...(b.subject
        ? ([
            { t: "note", title: "Which subject do you want to study?", text: "You haven't told us yet, so there's no programme in this message. Add your subject and the ones that fit appear on your shortlist straight away." },
            { t: "button", label: "Add your subject", href: `${site}/profile?tab=overview&fill=1#missing`, secondary: true },
          ] as Block[])
        : []),
    ],
    footer: CHECKED,
  };
}

// the same in plain words, for mail apps that show no layout
export function bestText(b: Best, today: string, site: string, unsubscribe: string): string {
  const m = bestEmail(b, today, site);
  const lines = m.blocks.flatMap((x): string[] => {
    if (x.t === "p") return [x.text.replace(/\*\*/g, ""), ""];
    if (x.t === "heading") return [x.text];
    if (x.t === "rows") return [...x.rows.map((r) => `- ${r.title} (${r.right})\n  ${r.sub}`), ""];
    if (x.t === "note") return [`${x.title}. ${x.text}`, ""];
    if (x.t === "button") return [`${x.label}: ${x.href}`, ""];
    return [];
  });
  return [m.headline, "", ...lines, m.footer, "", `Stop these emails: ${unsubscribe}`].join("\n");
}

// what's kept of a message that went out: enough for the WhatsApp one, sent later, to say the same (lib/whatsapp-server)
export const kept = (b: Best) => ({
  setup: b.setup,
  ...(b.doubt ? { doubt: true } : {}),
  ...(b.subject ? { subject: true } : {}),
  programmes: b.programmes.map(({ id, name, school, deadline, sure, form }) => ({ id, name, school, deadline, ...(sure === false ? { sure } : {}), ...(form ? { form } : {}) })),
  awards: b.awards.map(({ id, name, sponsor, at, deadline, place }) => ({ id, name, sponsor, ...(at ? { at } : {}), deadline, ...(place ? { place } : {}) })),
});

// what the WhatsApp message says: the names, the first date, and what to do next. one line each (Meta allows no line
// breaks inside a value)
export function bestWhatsApp(b: Pick<Best, "programmes" | "awards" | "setup">, today: string): { matches: string; awards: string; first: string; summary: string; next: string } {
  const site = "tryivyward.com";
  const ps = b.programmes.map((p) => clip(`${p.name} at ${p.school}`, 90));
  const as = b.awards.map((a) => [clip(a.name, 70), givenBy(a).at ?? givenBy(a).by].filter(Boolean).join(", ") + (placeFirst(a) ? ` (apply for the place by ${date(a.place!)})` : a.deadline ? ` (closes ${date(a.deadline)})` : ""));
  const next = soonest(b);
  if (b.setup) {
    return { matches: "", awards: list(as), first: "", summary: "your set-up isn't finished, so there are no programmes matched to you yet", next: "reply here with *ready* and answer two quick questions, the level you want to study and where" };
  }
  const start = b.programmes[0] ? clip(b.programmes[0].school, 60) : clip(b.awards[0]?.name ?? "your matches", 60);
  return {
    matches: list(ps),
    awards: list(as),
    first: next ? `${date(next.d, { day: "numeric", month: "long", year: "numeric" })}${next.sure ? "" : " (check it with the school)"}` : "",
    summary: [ps.length ? `your best ${ps.length === 1 ? "match is" : "matches are"} ${list(ps)}` : "", as.length ? `${ps.length ? "and " : ""}you can apply for ${list(as)}` : ""].filter(Boolean).join(", "),
    next: next ? `log in at ${site} today and start with ${clip(next.name, 60)}, which ${next.place ? "needs your application for the place by" : next.sure ? "closes on" : "may close on"} ${date(next.d)}` : `log in at ${site} and start with ${start}`,
  };
}
