// the people who write a student's references: how many to name, and the email that asks them. they're asked for on the day
// an application starts, because letters take weeks. the email is a letter with its blanks filled in, not a model's
// writing: it goes to somebody's professor, and it has to work while the AI is paused. nothing is sent until the student
// has read it. pure

export interface Referee {
  name: string;
  email?: string | null;
  title?: string | null; // "Dr", or their job: "Senior Lecturer"
  organization?: string | null;
  relationship?: string | null; // "my lecturer", "Manager"
}

type StudyLevel = "undergraduate" | "masters" | "phd" | null;
// what the plan found on the school's pages, or what's usual: two for a master's or a PhD, one for a bachelor's
export const refereesNeeded = (level: StudyLevel, planned?: number | null): number => (typeof planned === "number" ? Math.min(Math.max(planned, 0), 4) : level === "undergraduate" ? 1 : 2);

// how many the plan says it takes: "2", "2-3" (the fewest), "0" when a page says none. null: no page said
export function countOf(said: string | null | undefined): number | null {
  const n = /\d+/.exec(said ?? "")?.[0];
  return n ? Math.min(Number(n), 5) : null;
}

// the same, from a plan already made. before 2 january 2027 a plan wrote 0 for "no page said" as well as for none
export const lettersIn = (plan: { references?: unknown; no_references?: unknown } | null | undefined): number | null => (typeof plan?.references === "number" && (plan.references > 0 || plan.no_references === true) ? plan.references : null);

export interface RefereeAsk {
  need: number;
  more: number; // how many people are still to be named
  sure: boolean; // the school's own number, rather than what's usual
}
// who's still to be named for one application. null: nobody, because the school takes no letters, enough people are on file,
// or the letters are already asked for or here
export function refereeAsk(i: { level: StudyLevel; planned: number | null; have: number; asked?: number; letters?: number }): RefereeAsk | null {
  const need = refereesNeeded(i.level, i.planned);
  if (Math.max(i.have, i.asked ?? 0, i.letters ?? 0) >= need) return null;
  return { need, more: need - i.have, sure: i.planned !== null };
}

const WORDS = ["none", "one", "two", "three", "four"];
export function askWords(a: RefereeAsk, o: { school: string; level: StudyLevel; award?: boolean }): { title: string; line: string } {
  const title = a.need === 1 ? "Who can write your reference?" : a.more < a.need ? `Name ${a.more === 1 ? "one more person" : `${WORDS[a.more]} more people`} for your references` : "Who can write your references?";
  const how = a.sure ? `${o.school} asks for ${WORDS[a.need]}.` : o.award ? "Most scholarships ask for two." : o.level === "undergraduate" ? "Most universities ask for one." : `Most ${o.level === "phd" ? "PhDs" : "master's programmes"} ask for two.`;
  return { title, line: `${how} ${o.level === "undergraduate" ? "Pick a teacher, or someone at your school who knows your work." : "Pick people who know your work: a lecturer, a supervisor or a manager."} Letters take weeks, so ask early.` };
}

// the same in one line, for a list of things to do
export const refereeTurn = (a: RefereeAsk, school: string): { title: string; body: string } => ({
  title: a.need === 1 ? "Name someone to write your reference" : a.more < a.need ? `Name ${a.more === 1 ? "one more person" : `${WORDS[a.more]} more people`} for your references` : `Name ${WORDS[a.more]} people for your references`,
  body: a.sure ? `${school} asks for ${WORDS[a.need]}. Letters take weeks, so ask early` : "Letters take weeks, so ask early",
});

// what's wrong with what they typed, in their words. mine: the applicant's own addresses
export function refereeProblem(r: { name: string; email: string }, mine: string[] = []): string | null {
  const name = r.name.trim(), email = r.email.trim().toLowerCase();
  if (name.replace(/[^\p{L}]/gu, "").length < 2 || /\d|@/.test(name)) return "Write their name as you'd say it, like Dr Ada Bello";
  if (!email) return `Add ${name}'s email, so your agents can write to them`;
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(email)) return `Check ${name}'s email: it looks incomplete`;
  if (mine.some((m) => m.toLowerCase() === email)) return "That's your own email. Schools write to the person giving the reference";
  return null;
}

const plain = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\b(dr|prof|professor|mr|mrs|ms|miss|engr|rev|pastor|chief)\b\.?/g, "").replace(/[^\p{L}\p{N}@.]+/gu, " ").trim();
// the one already on file this is: the same address, or the same name while one of the two has no address yet
export const sameReferee = <R extends { name: string; email?: string | null }>(r: { name: string; email?: string | null }, on: R[]): R | undefined =>
  on.find((x) => !!x.email && !!r.email && x.email.toLowerCase() === r.email.toLowerCase()) ?? on.find((x) => plain(x.name) === plain(r.name) && (!x.email || !r.email));

const HONOUR = /^(dr|prof|professor|mr|mrs|ms|miss|engr|rev|pastor|chief|sir|madam)\.?$/i;
const SHORT: Record<string, string> = { dr: "Dr", prof: "Professor", professor: "Professor", mr: "Mr", mrs: "Mrs", ms: "Ms", miss: "Miss", engr: "Engr", rev: "Rev", pastor: "Pastor", chief: "Chief", sir: "Sir", madam: "Madam" };
const honour = (s: string) => SHORT[s.toLowerCase().replace(/\.$/, "")];
// "Dear Dr Bello" when they have a title, and the whole name when they don't: first names aren't ours to choose
export function greeting(r: Pick<Referee, "name" | "title">): string {
  const words = r.name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "Hello";
  const own = HONOUR.test(words[0]) ? honour(words[0]) : null, rest = own ? words.slice(1) : words;
  const title = own ?? (r.title && HONOUR.test(r.title.trim()) ? honour(r.title.trim()) : null);
  return `Dear ${[title, title && rest.length > 1 ? rest[rest.length - 1] : rest.join(" ")].filter(Boolean).join(" ")}`;
}

// how they know each other, as the student would write it. nothing when what's on file doesn't make a sentence
export function known(r: Pick<Referee, "relationship" | "organization">): string | null {
  const how = (r.relationship ?? "").trim().replace(/[.;]+$/, "").replace(/^(he|she|they) (is|was|are|were) /i, "").replace(/^(my|a|an|the) /i, "");
  const at = (r.organization ?? "").trim();
  if (!how || how.length > 60 || /\d|@|https?:/i.test(how)) return at && at.length <= 80 ? `You know my work from ${at}.` : null;
  const role = /^[A-Z]{2,}$/.test(how) ? how : how.charAt(0).toLowerCase() + how.slice(1);
  return `You know my work, as my ${role}${at && at.length <= 80 && !role.toLowerCase().includes(at.toLowerCase()) ? ` at ${at}` : ""}.`;
}

// who is asked for which application: the people on file in their order, the ones already asked for it first
export function whoWrites(i: { apps: { id: string; need: number }[]; people: string[]; asked: { to: string; apps: string[] }[] }): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const a of i.apps) {
    const already = new Set(i.asked.filter((l) => l.apps.includes(a.id)).map((l) => l.to.toLowerCase()));
    for (const p of i.people.filter((x) => !already.has(x.toLowerCase())).slice(0, Math.max(0, a.need - already.size))) out.set(p, [...(out.get(p) ?? []), a.id]);
  }
  return out;
}

const longDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export interface ToWrite {
  programme: string;
  school: string;
  award: boolean;
  due: string | null;
}
const the = (s: string) => (/^(the|a|an) /i.test(s) ? s : `the ${s}`);
const what = (a: ToWrite) => (a.award ? `${a.programme}${/\b(scholarship|award|fellowship|grant|bursary)s?\b/i.test(a.programme) ? "" : " scholarship"}${a.programme.includes(a.school) ? "" : ` from ${a.school}`}` : `${a.programme} at ${a.school}`);

// one email for each person, whatever the number of schools: a pile of them, one for each school, is never sent.
// wrote: they've had an email about other schools already
export function refereeLetter(o: { applicant: string; referee: Referee; apps: ToWrite[]; wrote?: boolean }): { subject: string; body: string } {
  const [one] = o.apps, several = o.apps.length > 1, n = WORDS[o.apps.length] ?? String(o.apps.length);
  const kinds = o.apps.every((a) => a.award) ? "scholarships" : o.apps.some((a) => a.award) ? "places and scholarships" : "universities";
  const list = o.apps.map((a) => `- ${what(a).replace(/^the /i, "")}${a.due ? `, closing ${longDay(a.due)}` : ""}`).join("\n");
  const again = several ? "I'm also applying for these, and I'd be grateful if you would write for them too." : `I'm also applying for ${the(what(one))}, and I'd be grateful if you would write for that one too.`;
  const first = several ? `I'm applying to ${n} ${kinds}, and I'd be grateful if you would write me a reference for each.` : `I'm applying for ${the(what(one))}, and I'd be grateful if you would write me a reference.`;
  const next = several ? "If you say yes, each of them will write to you itself, usually with a link to its own form." : `If you say yes, the ${one.award ? "scholarship" : "school"} will write to you itself, usually with a link to its own form.`;
  return {
    subject: several ? `Would you write me references for ${n} applications?` : `Would you write me a reference for ${one.award ? one.programme : one.school}?`,
    body: [
      `${greeting(o.referee)},`,
      o.wrote ? `I wrote to you about a reference. ${again}` : ["I hope you're well.", first, known(o.referee)].filter(Boolean).join(" "),
      ...(several ? [list] : []),
      `${!several && one.due ? `The closing date is ${longDay(one.due)}. ` : ""}${next} I can send you my CV and the points I'd like them to hear about.`,
      "If you'd rather not, or there isn't enough time, please just tell me. I'll understand.",
      `Thank you,\n${o.applicant.trim()}`,
    ].join("\n\n"),
  };
}
