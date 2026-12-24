import type { Ask } from "@/lib/app/home";
import { daysLeft, sentence, todayIso, type School } from "@/lib/app/shared";
import { decideAt, wordsFor } from "@/lib/decision-words";

// what the agents ask the applicant, on a phone: is this really what the school decided, may we fill in this form,
// shall we look elsewhere too. the rows are the website's own (table approvals, components/decisions) and the answer
// goes to the same route (POST /api/approvals/{id}); here they're worded for a small screen. pure

export type DecisionRow = {
  id: string;
  kind: string;
  title: string;
  summary: string | null;
  urgency?: number | null;
  application_id?: string | null;
  payload: {
    options?: string[];
    ids?: string[];
    link?: string | null;
    linkLabel?: string;
    due?: string | null;
    decision?: string;
    thread?: string | null;
    proved?: boolean;
    what?: string; // a form: what it's for (lib/followups FollowupKind)
    name?: string; // and what it's called
    why?: string | null;
  } | null;
};
export type Outcome = "admitted" | "interview" | "waitlisted" | "rejected";
export type Decision = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  todo: string | null; // what the school asks them to do, as its email says it
  // what each option sends back as `choice`
  options: { value: string; label: string }[];
  from: (string | null)[]; // for two papers that disagree: which paper says each one, when that's clear
  free: boolean; // none of these is right: they can type what is
  yes: string;
  no: string;
  said: string; // after a yes
  link: string | null; // the email, or the form, to look at first
  linkLabel: string | null;
  site: string | null; // where a form opens, in full
  name: string | null; // and what it's called. for two papers that disagree: what about
  paper: Paper | null; // what would settle it
  due: string | null;
  outcome: Outcome | null; // what the school decided, as its email says it
  doubt: boolean; // the email couldn't be traced to the school
  urgency: number;
  school: School | null;
  applicationId: string | null;
};

// two papers disagree. the agents name what about ("Trove enterprise campaign volume"), not always as a question
export type Paper = { kind: string; label: string };
const PAPERS: [RegExp, Paper][] = [
  [/ielts|toefl|duolingo|\bpte\b|english|gmat|\bgre\b|\bsat\b|\bscores?\b/i, { kind: "test_score", label: "Scan your score report" }],
  [/\bc?gpa\b|\bgrades?\b|\bmarks?\b|transcript/i, { kind: "transcript", label: "Scan your transcript" }],
  [/graduat|degree|finish|certificate/i, { kind: "degree_certificate", label: "Scan your certificate" }],
  [/\b(full|first|last|middle|legal|family) name\b|surname|birth|nationality|citizen|passport/i, { kind: "passport", label: "Scan your passport" }],
];
export function factOf(topic: string): { title: string; name: string | null; paper: Paper | null } {
  const asks = /\?\s*$/.test(topic);
  return { title: asks ? sentence(topic.trim()) : "Which one is right?", name: asks ? null : sentence(topic.trim()), paper: PAPERS.find(([re]) => re.test(topic))?.[1] ?? null };
}

// "Your CV says 2016 and your transcript says 2017.": which paper says which. nothing when it isn't clear, so the app
// never puts a version on the wrong paper
const PAPER_NAMES = /(?<![\p{L}\p{N}])(cv|r[ée]sum[ée]|transcript|degree certificate|certificate|diploma|passport|score report|test report|cover letter|reference letter|admission letter|linkedin|spreadsheet)(?![\p{L}\p{N}])/giu; // \b wouldn't do: to it é isn't a letter
const PAPER_WORDS: Record<string, string> = { cv: "CV", linkedin: "LinkedIn", resume: "CV", "résumé": "CV", "resumé": "CV" };
export function sourcesOf(summary: string | null | undefined, options: string[]): (string | null)[] {
  const text = summary ?? "";
  const papers = [...text.matchAll(PAPER_NAMES)].map((m) => ({ at: m.index, name: `Your ${PAPER_WORDS[m[1].toLowerCase()] ?? m[1].toLowerCase()}` }));
  const said = options.map((o) => {
    const m = o.trim() ? new RegExp(`(?<![\\p{L}\\p{N}])${o.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").exec(text) : null;
    return m ? m.index : -1;
  });
  if (!papers.length || said.some((x) => x < 0)) return options.map(() => null);
  const first = Math.min(...said);
  const before = papers[0].at < first; // "your CV says 2016", or "2016 on your CV"
  const out = said.map((p) => {
    const edge = before ? Math.max(-1, ...said.filter((x) => x < p)) : Math.min(Infinity, ...said.filter((x) => x > p));
    const near = before ? papers.filter((x) => x.at < p && x.at > edge).at(-1) : papers.find((x) => x.at > p && x.at < edge);
    return near?.name ?? null;
  });
  return out.some((x, i) => x === null || out.indexOf(x) !== i) ? options.map(() => null) : out;
}

const OUTCOMES: Record<Outcome, (s: string) => string> = {
  admitted: (s) => `${s} said yes`,
  interview: (s) => `${s} wants to meet you`,
  waitlisted: (s) => `You're on ${s}'s waiting list`,
  rejected: (s) => `${s} said no`,
};
// on the website a decision is recorded; here its title says what the school decided, and the button whether that's so
const SO: Record<Outcome, string> = {
  admitted: "Noted. Your agents plan what's next",
  interview: "Noted. Your agents help you get ready",
  waitlisted: "Noted. Your agents plan your next move",
  rejected: "Noted. One no doesn't decide this",
};
const DOUBT = /\s*We couldn't confirm this email really came from .*?: check before you act on it\.?/i; // lib/inbox. the app says it by itself
const ASKS_FILL = "Your agents fill it in with your name and contact details and, if it asks, your studies and documents.";

const host = (u: string | null | undefined) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

export function decisionOf(d: DecisionRow, school: School | null = null): Decision {
  const p = d.payload ?? {};
  const outcome = d.kind === "record_decision" && p.decision && p.decision in OUTCOMES ? (p.decision as Outcome) : null;
  const doubt = p.proved === false || DOUBT.test(d.summary ?? "");
  const [yes, no, said] = !outcome ? wordsFor(d.kind) : doubt ? ["Yes, it's from them", "No, it isn't", SO[outcome]] : ["That's right", "Not right", SO[outcome]];
  const form = d.kind === "fill_form";
  const { body, todo } = wordsOf(d);
  const fact = d.kind === "fact_confirm" ? factOf(d.title) : null;
  return {
    id: d.id,
    kind: d.kind,
    title: fact?.title ?? titleOf(d, school, outcome, doubt),
    body: body || null,
    todo,
    options: ["fact_confirm", "decision_check"].includes(d.kind) ? (p.options ?? []).map((o, i) => ({ value: d.kind === "decision_check" ? (p.ids?.[i] ?? o) : o, label: o })) : [],
    from: d.kind === "fact_confirm" ? sourcesOf(d.summary, p.options ?? []) : [],
    free: d.kind === "fact_confirm",
    yes,
    no,
    said,
    // the conversation is in the app; Gmail's own address only when we never kept the email
    link: p.thread ? `/messages?t=${p.thread}` : (p.link ?? null),
    linkLabel: p.thread || p.link ? (p.linkLabel ?? "Open the email") : null,
    site: form ? host(p.link) : null,
    name: form && p.name ? sentence(p.name.trim().replace(/[.?!]+$/, "")) : (fact?.name ?? null),
    paper: fact?.paper ?? null,
    due: p.due ?? null,
    outcome,
    doubt,
    urgency: d.urgency ?? 0,
    school,
    applicationId: d.application_id ?? null,
  };
}

function titleOf(d: DecisionRow, s: School | null, outcome: Outcome | null, doubt: boolean): string {
  const p = d.payload ?? {};
  if (outcome && s) return doubt ? `Is this really from ${s.short}?` : OUTCOMES[outcome](s.short);
  if (d.kind === "fill_form" && p.name)
    return p.what === "register_event" ? "Register you for this event?" : p.what === "book_interview" ? "Book your interview slot?" : p.what === "claim_fee_waiver" ? "Fill in the fee waiver form?" : "Fill in this form for you?";
  if (!s) return d.title;
  // their school is on the screen already: its name once, and short
  const bare = s.name.split(",")[0].trim();
  return sentence([s.name, bare].reduce((t, n) => (t.startsWith(`${n}: `) ? t.slice(n.length + 2) : t), d.title).split(s.name).join(s.short).split(bare).join(s.short));
}

// "They'd love to have you. · to do: Reply · by 2027-04-15" is one line on the website. here each has a place of its own
function wordsOf(d: DecisionRow): { body: string; todo: string | null } {
  const p = d.payload ?? {};
  if (d.kind === "fill_form" && p.name) return { body: [p.why?.trim().replace(/\.?$/, "."), ASKS_FILL].filter(Boolean).join(" "), todo: null };
  const parts = (d.summary ?? "")
    .replace(DOUBT, "")
    .split(" · ")
    .map((x) => (p.due ? x.replace(`by ${p.due}`, "") : x).trim())
    .filter(Boolean);
  const todo = parts.find((x) => /^to do: /i.test(x));
  return { body: parts.filter((x) => x !== todo).join("\n\n"), todo: todo ? sentence(todo.slice(7).trim().replace(/\.$/, "")) : null };
}

// one line under it on Home, before it's opened
function lineOf(d: Decision): string | null {
  switch (d.kind) {
    case "record_decision":
      if (d.doubt) return "We couldn't trace the email. Check it first";
      return d.outcome === "admitted" ? "Open it, then your agents plan what's next" : d.outcome === "interview" ? "Open it, and get ready with your agents" : d.outcome === "rejected" ? "One no doesn't decide this" : "Your agents know what to do next";
    case "fill_form":
      return d.name ?? (d.site ? `It opens on ${d.site}` : "Nothing is filled in until you say yes");
    case "confirm_acceptance":
      return "Say yes, and your move starts";
    case "decision_check":
      return "Tell your agents what they said";
    case "decline_others":
      return "You read and send each email";
    case "find_more":
      return "Your agents look for ones still open";
    case "destination_advice":
      return "Your agents have a suggestion";
    case "us_visa_suspension":
      return "Your agents need to know what you want";
    case "fact_confirm":
      return d.name ?? "Two of your papers disagree";
    default:
      return d.body?.split("\n")[0] ?? null;
  }
}

export function askAbout(d: Decision, today = todayIso()): Ask {
  // an admission's reply-by date is months away, and this isn't what it's for
  const due = d.kind === "school_action" ? d.due : null;
  return {
    key: `decide:${d.id}`,
    kind: "decide",
    title: d.title,
    body: lineOf(d),
    action: d.kind === "record_decision" ? "Open it" : d.kind === "school_action" ? "See it" : "Answer",
    href: decideAt(d.id),
    minutes: 1,
    urgent: d.urgency >= 8,
    school: d.school,
    applicationId: d.applicationId,
    deadline: due,
    days: daysLeft(due, today),
    alt: null,
  };
}

// everything that waits for them, in order. a school's yes is the day's news and comes before all of it, and so does
// an invitation to meet; what holds something up comes next; advice waits its turn
export function inOrder(first: Ask | null, rest: Ask[], questions: Decision[], today = todayIso()): Ask[] {
  const news = questions.filter((d) => !d.doubt && (d.kind === "confirm_acceptance" || d.outcome === "admitted" || d.outcome === "interview"));
  const left = questions.filter((d) => !news.includes(d));
  const ask = (d: Decision) => askAbout(d, today);
  return [...news.map(ask), ...(first ? [first] : []), ...left.filter((d) => d.urgency >= 6).map(ask), ...rest, ...left.filter((d) => d.urgency < 6).map(ask)];
}
