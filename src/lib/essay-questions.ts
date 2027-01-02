// essays, ask first and write second (plan for the agents, step 2, approved 31 dec 2026). an essay is only as good as what
// the student has told us, and a check that asks for evidence can't get it from the writer. so the agents ask a few short
// questions, write from the answers, and ask once more when something is still missing, instead of writing the same thing
// again. what to ask, how long an essay waits for it, and what a check means. pure, so it's tested

// a question for an essay is kept beside the ones schools' forms ask (portal_questions): it's asked and answered in all the
// same places. its field_type says it's for an essay, and its sheet_key which one
export const ESSAY = "essay";
// the others: what schools' forms ask. a plain "not essay" would also drop the rows with no type
export const FORMS = `field_type.is.null,field_type.neq.${ESSAY}`;
export const essayKey = (artifactId: string) => `${ESSAY}:${artifactId}`;
export const essayIn = (sheetKey: string | null | undefined): string | null => (sheetKey?.startsWith(`${ESSAY}:`) ? sheetKey.slice(ESSAY.length + 1) : null);

export type Wanted = { essay: string; ask: string };
export type Piece = { id: string; title: string };
export const PER_ESSAY = 5, PER_APPLICATION = 6;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const wordsOf = (s: string) => new Set(plain(s).split(" ").filter((w) => w.length > 3));
// how much of the shorter one is in the other, by their longer words
function alike(a: string, b: string): number {
  const [x, y] = [wordsOf(a), wordsOf(b)];
  const small = Math.min(x.size, y.size);
  return small ? [...x].filter((w) => y.has(w)).length / small : plain(a) === plain(b) ? 1 : 0;
}
// an essay's name without the words every essay has in it
const named = (title: string) => plain(title).replace(/\b(essays?|statements?|answers?|short|words?|questions?|prompts?)\b/g, " ");
// theirs to bring up, never ours to ask
const PRIVATE = /\b(religio\w*|faith|church|mosque|pregnan\w*|disab\w*|illness|diagnos\w*|hiv|depress\w*|mental health|abus\w*|trauma\w*|sexual\w*|politic\w*|ethnic\w*|tribe|caste|immigration|visa refus\w*|divorc\w*|bereave\w*)\b/i;

// the questions worth sending, from what the planner proposed: for an essay this application has, short, not about
// something private, and not one they've been asked before in other words
export function questionsFor(raw: Wanted[], essays: Piece[], before: string[] = []): { artifactId: string; ask: string }[] {
  const out: { artifactId: string; ask: string }[] = [];
  const asked = [...before];
  for (const q of raw) {
    const ask = q.ask.replace(/\s+/g, " ").trim();
    if (ask.length < 12 || ask.length > 240 || PRIVATE.test(ask)) continue;
    const essay = essays.find((e) => plain(e.title) === plain(q.essay)) ?? essays.find((e) => alike(named(e.title), named(q.essay)) >= 0.6) ?? (essays.length === 1 ? essays[0] : undefined);
    if (!essay || out.length >= PER_APPLICATION || out.filter((x) => x.artifactId === essay.id).length >= PER_ESSAY) continue;
    if (asked.some((b) => alike(b, ask) >= 0.8)) continue;
    asked.push(ask);
    out.push({ artifactId: essay.id, ask });
  }
  return out;
}

// three questions that help any essay, for when nothing can be planned because the agents rest: asked once, and kept as
// their stories like every other answer. the plan asks its own when it's made
export const START = "start";
const STARTERS = {
  undergraduate: ["What first got you interested in the subject you want to study, and what did you do next?", "What have you done outside class that you're proud of, and what was your part in it?", "What do you hope to do in the first few years after you graduate?"],
  later: ["What happened that made you choose your field, and what did you do next?", "Which piece of work or study are you proudest of, and what was your part in it?", "What do you want to do in the first few years after this degree, and where?"],
};
export const startersFor = (level?: string | null): string[] => (level === "undergraduate" ? STARTERS.undergraduate : STARTERS.later);

// how many minutes answering takes: a few lines each, and some thought
export const answering = (n: number) => Math.min(15, 3 * n);

const DAY = 86_400_000, HOUR = 3_600_000;
const daysTo = (closes: string | null, now: Date) => (closes ? Math.round((Date.parse(closes) - Date.parse(now.toISOString().slice(0, 10))) / DAY) : null);

// how long an essay waits for the answers, in hours. it's written from what's on file when the time is up, so nothing
// stops because a message wasn't seen. nothing at all when the school closes tomorrow
export function waitsFor(closes: string | null, now = new Date()): number {
  const d = daysTo(closes, now);
  if (d === null || d > 14) return 72;
  return d > 7 ? 48 : d > 3 ? 24 : d > 1 ? 6 : 0;
}

// when it's written, once they've answered: straight away after the last answer. after some of them, half a day later if no
// more come (sooner when the school closes this week), and never later than it was going to be
export function writeAt(planned: Date | null, left: number, closes: string | null, now = new Date()): Date {
  if (!left) return now;
  const d = daysTo(closes, now);
  const quiet = new Date(now.getTime() + (d === null || d > 7 ? 12 : d > 3 ? 6 : 2) * HOUR);
  return planned && planned < quiet ? planned : quiet;
}

// ---- what a check means: true, and strong ----

export const ROUNDS = 2; // two passes catch most of what rewriting can fix
export const ASKS = 2; // and this many more questions at most, one at a time
export type Checked = {
  passed: boolean; // the checker would send it
  claims: number; // things it says that we can't find in what the student told us
  holes: number; // "[insert ...]"
  over: boolean; // longer than the school allows
  ask: boolean; // there's one question whose answer would help most
};
// ready: it's the student's turn. again: another draft. strict: a last one that only takes out what isn't true. cut: take
// those sentences out ourselves. ask: one more question, and it waits
export type Next = "ready" | "again" | "strict" | "cut" | "ask";

// an essay that says something we can't match is never ready. one that's true but could be stronger is, once there's nothing
// left to try: the student is told which it is
export function afterCheck(c: Checked, s: { round: number; strict?: boolean; asked: number; canWait: boolean }): { next: Next; isTrue: boolean; strong: boolean } {
  const isTrue = c.claims === 0 && c.holes === 0;
  const strong = isTrue && c.passed && !c.over;
  const last = ROUNDS + s.asked; // an answer is something new to write with, so it's worth a round
  const next: Next = strong
    ? "ready"
    : !isTrue
      ? s.strict ? "cut" : s.round >= last ? "strict" : "again"
      : c.ask && s.asked < ASKS && s.canWait
        ? "ask"
        : (s.round < last || (c.over && s.round <= last)) && !s.strict
          ? "again"
          : "ready";
  return { next, isTrue, strong };
}

// a draft in the queue that waits for the student: they're told it waits for them, not that the agents are writing. `go`
// is set when they've answered (or skipped) the last question
export const waitsForThem = (payload: unknown): boolean => {
  const p = payload as { hold?: boolean; go?: boolean } | null;
  return !!p?.hold && !p.go;
};

// a checked draft that's theirs now: to read, or to settle a line in it that we can't find in what they've told us
export const theirTurn = (critique: unknown): boolean => ["ready", "blocked"].includes((critique as { status?: string } | null)?.status ?? "");

// the lines in a version that we can't find in what the student has told us. none once the text is their own
type Kept = { author?: string | null; critique?: unknown } | null | undefined;
export function unmatched(v: Kept): string[] {
  const c = (v?.critique ?? null) as { unsupported_claims?: unknown[]; edited_by_user?: boolean } | null;
  return !v || /^user/.test(v.author ?? "") || c?.edited_by_user ? [] : (c?.unsupported_claims ?? []).map(String);
}

// the sentences of a text, in their paragraphs, with the space that follows each
const SENTENCE = /[^.!?\n]+(?:[.!?]+(?=["”’')\]]*(?:\s|$))["”’')\]]*|[.!?]+(?=\S)[^.!?\n]*)*\s*/g;

// a text without the sentences the checker couldn't match. null when one of them can't be found, or when too little is left
// to be an essay: then it's the student's to change
export function cutSentences(text: string, quotes: string[]): { text: string; cut: string[] } | null {
  const paras = text.split(/\n{2,}/).map((p) => (p.match(SENTENCE) ?? [p]).map((s) => s.trim()).filter(Boolean));
  const gone = new Set<string>();
  for (const q of quotes) {
    const want = plain(q);
    if (!want) return null;
    const hits = paras.flatMap((p, i) => p.map((s, j) => ({ at: `${i}:${j}`, s: plain(s) }))).filter(({ s }) => s && (s.includes(want) || want.includes(s)));
    const near = hits.length ? hits : paras.flatMap((p, i) => p.map((s, j) => ({ at: `${i}:${j}`, s, like: alike(s, q) }))).filter((x) => x.like >= 0.75 && wordsOf(x.s).size >= 3).sort((a, b) => b.like - a.like).slice(0, 1);
    if (!near.length) return null;
    near.forEach((h) => gone.add(h.at));
  }
  const cut = paras.flatMap((p, i) => p.filter((_, j) => gone.has(`${i}:${j}`)));
  const kept = paras.map((p, i) => p.filter((_, j) => !gone.has(`${i}:${j}`)).join(" ")).filter(Boolean).join("\n\n");
  const n = (t: string) => (t.match(/\S+/g) ?? []).length;
  return n(kept) >= Math.max(60, n(text) * 0.6) ? { text: kept, cut } : null;
}

// ---- the school's own question ----

// what an essay answers when the school hasn't published this year's question: it says so where the question is shown, and
// the student adapts it when the question is out
const BASE = "This school hasn't published this year's question. ";
const LAST_YEAR = "Last year's question. This year's isn't out yet. ";
export type From = "this_year" | "last_year" | "none";
export const promptSaying = (from: From, prompt: string) => (from === "this_year" ? prompt : `${from === "last_year" ? LAST_YEAR : BASE}${prompt}`);
export const fromOf = (prompt: string | null | undefined): From => (prompt?.startsWith(BASE) || prompt?.startsWith("no published prompt found") ? "none" : prompt?.startsWith(LAST_YEAR) ? "last_year" : "this_year");
