// the Telegram bot's conversation: three questions, programmes that fit, and the scholarships a passport opens. the same
// search as the match page (lib/matches), so nothing here calls the AI or needs an account, and it works while the agents
// are paused. pure (what they sent goes in, what to say comes out), so it's tested. lib/telegram sends it.
import { ORIGINS, fitsFor } from "@/content/countries";
import { parseGoal } from "@/lib/goal-parse";
import type { StudyLevel } from "@/lib/match-rules";
import { REGIONS } from "@/lib/profile";
import { SITE } from "@/lib/site";

export const STEPS = ["level", "field", "where", "passport", "done"] as const;
export type Step = (typeof STEPS)[number];
export type Person = { source: string | null; level: StudyLevel | null; fields: string[]; regions: string[]; step: Step };
// a button either sends a word back to us (data, 64 bytes at most) or opens a page
export type Button = { text: string; data?: string; url?: string };
export type Say = { text: string; buttons: Button[][] };
export type Turn = {
  person: Person;
  say?: Say;
  replace?: Say; // put in place of the message whose button they tapped
  toast?: string; // the small notice Telegram shows after a tap
  find?: boolean; // show their matches
  awards?: string; // show the scholarships this passport opens
  forget?: boolean; // delete what we keep about them
};
export type Found = { school: string; program: string; country: string | null; deadline: { date: string } | null; funding: string | null; awards: number };

const LEVELS: [StudyLevel, string][] = [
  ["undergraduate", "Bachelor's"],
  ["masters", "Master's"],
  ["phd", "PhD"],
];
export const SUBJECTS = ["Computer Science", "Data Science", "Public Health", "Business", "Engineering", "Finance", "Economics", "Law"];
const PLACES = Object.keys(REGIONS);
const ALL = (1 << PLACES.length) - 1;
const placeName = (k: string) => (k === "europe" ? "Europe" : REGIONS[k]);

export const newPerson = (source: string | null = null): Person => ({ source, level: null, fields: [], regions: [], step: "level" });

// Telegram reads our messages as HTML: anything that came from a person or a school is escaped
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const levelName = (l: StudyLevel | null) => LEVELS.find(([k]) => k === l)?.[1] ?? "";
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const pairs = <T>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / 2) }, (_, i) => xs.slice(i * 2, i * 2 + 2));

// the places picked so far travel inside the buttons themselves, so two quick taps can't undo each other in the database
const fromMask = (m: number) => PLACES.filter((_, i) => m & (1 << i));
const readMask = (s: string | undefined) => (/^\d{1,4}$/.test(s ?? "") ? Number(s) & ALL : 0);

// a link to the site, marked as the bot's, with the ad they came from
export function siteLink(path: string, p: Pick<Person, "source">, extra: Record<string, string> = {}): string {
  const u = new URL(path, SITE.url);
  for (const [k, v] of Object.entries({ ...extra, utm_source: "telegram", utm_medium: "bot", utm_campaign: p.source ?? "bot" })) u.searchParams.set(k, v);
  return u.toString();
}

// sign-up carries the answers into setup, as the match page does (app/match/matcher.tsx)
function signUp(p: Person): string {
  const carry = new URLSearchParams();
  if (p.level) carry.set("level", p.level);
  if (p.fields.length) carry.set("fields", p.fields.join("|"));
  if (p.regions.length) carry.set("regions", p.regions.join(","));
  return siteLink("/login", p, { mode: "signup", next: `/onboarding${carry.size ? `?${carry}` : ""}` });
}

const askLevel = (first: boolean): Say => ({
  text: `${first ? "Hi, this is Ivyward AI. I help you study abroad, from your first application to your first day in school.\n\nLet's start with programmes that fit you: three quick questions, free, no account needed.\n\n" : ""}<b>What do you want to study for?</b>`,
  buttons: [LEVELS.map(([k, text]) => ({ text, data: `l:${k}` }))],
});
const askField = (p: Person): Say => ({
  text: `${p.level ? `${levelName(p.level)}.\n\n` : ""}<b>Which subject?</b>\nTap one, or type your own.`,
  buttons: pairs(SUBJECTS.map((text, i) => ({ text, data: `f:${i}` }))),
});
function askWhere(p: Person, mask = 0): Say {
  return {
    text: `${esc([levelName(p.level), list(p.fields)].filter(Boolean).join(", "))}.\n\n<b>Where would you like to study?</b>\nTap as many as you like, then Show my matches.`,
    buttons: [
      ...pairs(PLACES.map((k, i) => ({ text: `${mask & (1 << i) ? "✓ " : ""}${placeName(k)}`, data: `r:${mask}:${i}` }))),
      [{ text: mask === ALL ? "✓ Anywhere" : "Anywhere", data: `r:${mask}:a` }],
      [{ text: "Show my matches", data: `go:${mask}` }],
    ],
  };
}
const askPassport = (): Say => ({ text: "<b>Which passport do you hold?</b>\nType your country, for example Nigeria, India or Brazil.", buttons: [] });
const help = (p: Person): Say => ({
  text: "Ivyward AI helps you study abroad, from your first application to your first day in school: programmes and scholarships that fit you, your essays and application forms, then your visa and your move. You check and sign before anything is sent.\n\n/match finds programmes\n/scholarships shows the ones your passport can apply for\n/stop deletes what you told me here\n\nQuestions? hello@tryivyward.com",
  buttons: [[{ text: "Find programmes", data: "again" }], [{ text: "How Ivyward works", url: siteLink("/how-it-works", p) }]],
});

const summary = (p: Person) => esc([levelName(p.level), list(p.fields), p.regions.length === PLACES.length ? "anywhere" : list(p.regions.map(placeName))].filter(Boolean).join(", "));

// the first question still open, or their matches when all three are answered
function next(p: Person, put: "say" | "replace"): Turn {
  if (!p.level) return { person: { ...p, step: "level" }, [put]: askLevel(false) };
  if (!p.fields.length) return { person: { ...p, step: "field" }, [put]: askField(p) };
  if (!p.regions.length) return { person: { ...p, step: "where" }, [put]: askWhere(p) };
  return { person: { ...p, step: "done" }, find: true, ...(put === "replace" ? { replace: { text: `${summary(p)}.`, buttons: [] } } : {}) };
}

const GREETING = /^(hi|hello|hey|selam|salam|good (morning|afternoon|evening|day)|thanks?|thank you|ok|okay|yes|no)\b[\s!.]*$/i;
// the subject in what they typed. one made only of other words ("I want to study") names none
function subjects(text: string): string[] {
  if (GREETING.test(text.trim())) return [];
  return parseGoal(text.slice(0, 200)).fields;
}

// something they typed. `was` is null for somebody new, or after /stop
export function onText(was: Person | null, raw: string): Turn {
  const text = raw.trim().slice(0, 300);
  const p = was ?? newPerson();
  const cmd = /^\/([a-z_]+)(?:@\w+)?(?:\s+(\S+))?/i.exec(text);
  if (cmd) {
    const word = cmd[1].toLowerCase();
    if (word === "start" || word === "match") {
      // the ad they came from first keeps the credit, as on the site
      const from = word === "start" && /^[\w-]{1,64}$/.test(cmd[2] ?? "") ? cmd[2] : null;
      return { person: newPerson(p.source ?? from), say: askLevel(word === "start") };
    }
    if (word === "scholarships") return { person: { ...p, step: "passport" }, say: askPassport() };
    if (word === "stop") return { person: p, forget: true, say: { text: "Done. What you told me here is deleted, and I won't message you. Send /start if you want to begin again.", buttons: [] } };
    return { person: p, say: help(p) };
  }
  if (!was) return { person: p, say: askLevel(true) };
  if (p.step === "passport") return { person: { ...p, step: "done" }, awards: text.slice(0, 60) };

  const said = parseGoal(text);
  const named = subjects(text);
  if (p.step === "level") {
    // "masters in public health in the UK" answers everything at once
    if (!said.level) return { person: p, say: askLevel(false) };
    return next({ ...p, level: said.level, fields: named, regions: said.regions }, "say");
  }
  if (p.step === "field") {
    if (!named.length) return { person: p, say: askField(p) };
    return next({ ...p, level: said.level ?? p.level, fields: named, regions: said.regions }, "say");
  }
  if (p.step === "where") {
    if (!said.regions.length) return { person: p, say: askWhere(p) };
    return next({ ...p, regions: said.regions }, "say");
  }
  // after their matches: a new wish starts a new search, keeping what they didn't change
  if (said.level || said.regions.length || named.length)
    return next({ ...p, level: said.level ?? p.level, fields: named.length ? named : p.fields, regions: said.regions.length ? said.regions : p.regions }, "say");
  return { person: p, say: help(p) };
}

// a button they tapped
export function onTap(was: Person | null, data: string): Turn {
  const p = was ?? newPerson();
  const [kind, a, b] = data.split(":");
  if (kind === "l") {
    const level = LEVELS.find(([k]) => k === a)?.[0];
    return level ? next({ ...p, level, fields: [], regions: [] }, "replace") : { person: p };
  }
  if (kind === "f") {
    const subject = /^\d$/.test(a ?? "") ? SUBJECTS[Number(a)] : undefined;
    return subject ? next({ ...p, fields: [subject], regions: [] }, "replace") : { person: p };
  }
  if (kind === "r" || kind === "go") {
    const mask = readMask(a);
    if (!p.level || !p.fields.length) return next({ ...p, regions: [] }, "say"); // an old button, after /stop
    if (kind === "go") return mask ? next({ ...p, regions: fromMask(mask) }, "replace") : { person: p, toast: "Tap at least one place first." };
    const i = Number(b);
    const now = b === "a" ? (mask === ALL ? 0 : ALL) : Number.isInteger(i) && i >= 0 && i < PLACES.length ? mask ^ (1 << i) : mask;
    return { person: { ...p, step: "where" }, replace: askWhere(p, now) };
  }
  if (kind === "again") return { person: newPerson(p.source), say: askLevel(false) };
  if (kind === "p") return { person: { ...p, step: "passport" }, say: askPassport() };
  return { person: p };
}

export function matchesMessage(p: Person, found: Found[]): Say {
  const more: Button[][] = [[{ text: "Scholarships for my passport", data: "p" }], [{ text: "Search again", data: "again" }]];
  if (!found.length)
    return {
      text: `We haven't checked any programmes for this yet: ${summary(p)}.\n\nTry more places, or a broader subject.`,
      buttons: [[{ text: "Search again", data: "again" }], [{ text: "Scholarships for my passport", data: "p" }]],
    };
  const rows = found.map((m, i) => {
    const facts = [
      m.deadline ? `Closes ${day(m.deadline.date)}` : "Deadline being checked",
      m.funding === "fully funded option" ? "Fully funded option" : m.funding ? "Funding possible" : "",
      m.awards ? `${m.awards} scholarship${m.awards > 1 ? "s" : ""} on file` : "",
    ].filter(Boolean);
    return `${i + 1}. <b>${esc(m.program.slice(0, 120))}</b>\n${esc([m.school, m.country].filter(Boolean).join(", ").slice(0, 140))}\n${facts.join(". ")}.`;
  });
  return {
    text: `<b>${found.length === 1 ? "1 programme that fits" : `${found.length} programmes that fit`}</b>\n${summary(p)}\n\n${rows.join("\n\n")}\n\nSave them with a free account, and Ivyward AI helps you apply: your essays, the application forms and scholarships, then your visa and your move. You check and sign before anything is sent.`,
    buttons: [[{ text: "Save these, start free", url: signUp(p) }], ...more],
  };
}

export const originFor = (typed: string) => {
  const t = typed.trim().toLowerCase().replace(/^the\s+/, "");
  return ORIGINS.find((o) => [o.name, o.demonym, o.iso].some((x) => x.toLowerCase().replace(/^the\s+/, "") === t)) ?? null;
};

// the major awards that take every nationality, for a country we have no list of its own for. read from the country
// guides, whose note on each award says so
const FOR_EVERYONE = fitsFor(ORIGINS[0]).filter((f) => /^Open to all (nationalities|non-UK citizens)/.test(f.note));

export function awardsMessage(p: Person, typed: string, open: { name: string; href: string }[]): Say {
  const o = originFor(typed);
  const again: Button[] = [{ text: "Find programmes", data: "again" }];
  const row = (a: { name: string; href: string }) => `• <a href="${esc(siteLink(a.href, p))}">${esc(a.name)}</a>`;
  if (!o || !open.length)
    return {
      text: `We don't have a list of its own for ${o ? esc(o.name) : `"${esc(typed)}"`} yet. These take students of almost every nationality:\n\n${FOR_EVERYONE.map(row).join("\n")}\n\nYou can also look through every scholarship we track, and who each one takes.`,
      buttons: [[{ text: "See all scholarships", url: siteLink("/scholarships", p) }], [{ text: "Try another country", data: "p" }], again],
    };
  const rows = open.slice(0, 10).map(row);
  return {
    text: `<b>Major scholarships that take ${esc(o.demonym)} students</b>\n\n${rows.join("\n")}\n\nEach page has the dates and what you need. Some are between rounds now.`,
    buttons: [[{ text: "Start free", url: signUp(p) }], [{ text: `More for ${o.name}`, url: siteLink(`/study-abroad/${o.slug}`, p) }], again],
  };
}

// when something of ours fails, they still get somewhere useful
export const sorry = (p: Pick<Person, "source"> | null): Say => ({
  text: "Something went wrong on our side. You can find your matches on the website instead: it asks the same three questions.",
  buttons: [[{ text: "Find programmes", url: siteLink("/match", p ?? { source: null }) }]],
});
