// one made-up applicant, for looking at the phone apps without an account: Ada, who applies from Lagos on 22 December.
// typed by the server's own answers, so a sample can't show a screen something the server would never send.
//   node tests/app-samples.ts <folder>      writes each answer as a file, named by its path under /api/app/v1
// "name@scene" is the same answer at another moment: the first evening, a quiet day, after the offers, with questions to
// answer, after a yes
import { mkdirSync, writeFileSync } from "node:fs";
import type * as T from "../src/lib/app/contract.ts";
// @ts-expect-error node runs this file as it is, and needs the whole name
import { ATTESTATION } from "../src/lib/attest.ts";
// @ts-expect-error the same
import { CAPABILITY_LABEL, PHONE_LABEL, PHONE_MODE, USER_SETTABLE } from "../src/lib/dial.ts";

type School = NonNullable<T.Ask["school"]>;
type Pass = T.Applications["items"][number];
type Line = T.Agents["now"][number];
const s = (id: string, name: string, short: string, city: string | null, country: string, look: School["look"]): School => ({ id, name, short, city, country, look });
const kb = s("kingsbridge", "Kingsbridge University", "Kingsbridge", "Toronto", "Canada", "clocktower");
const ht = s("halden", "Halden Technical University", "Halden", "Halden", "Norway", "blocks");
const co = s("corran", "Corran University", "Corran", "Corran", "United Kingdom", "spire");
const as = s("ashby", "Ashby University", "Ashby", "Ashby", "United States", "temple");
const ri = s("rivenhall", "Rivenhall Institute", "Rivenhall", "Rivenhall", "United Kingdom", "gothic");
const ea = s("eastmere", "Eastmere University", "Eastmere", "Boston", "United States", "dome");
const no = s("northfield", "Northfield University", "Northfield", "Northfield", "United States", "observatory");
const hb = s("harbourview", "Harbourview University", "Harbourview", "Harbourview", "Canada", "lighthouse");
const nk = s("norrvik", "Norrvik University", "Norrvik", "Norrvik", "Sweden", "waterfront");
const sg = s("garran", "St Garran University", "St Garran", "Garran", "United Kingdom", "bellhouse");

const today = "2026-12-22";
const at = (time: string, day = today) => `${day}T${time}:00.000Z`; // Lagos is an hour ahead: 7:46 here is 8:46 there
const days = (date: string, from = today) => Math.round((Date.parse(date) - Date.parse(from)) / 86_400_000);
const ask = (o: Partial<T.Ask> & Pick<T.Ask, "key" | "kind" | "title" | "href" | "minutes">): T.Ask => ({ body: null, action: "Open", urgent: false, school: null, applicationId: null, deadline: null, days: null, alt: null, ...o });
const due = (school: School, date: string, status: string, from = today): T.Due => ({ applicationId: school.id, school, date, days: days(date, from), status });

// ---- the agents ----
const lines: Line[] = [
  { key: "form:rivenhall", kind: "form", title: "Filling in Rivenhall's form", detail: "Page 4 of 7, work experience", school: ri, href: "/applications/rivenhall", watch: "rivenhall" },
  { key: "search:ca", kind: "search", title: "Reading three programmes", detail: "In Canada, about 4 minutes left", school: null, href: "/shortlist", watch: null },
  { key: "essay:ashby", kind: "essay", title: "Redrafting an essay for Ashby", detail: "With the story you added last night", school: as, href: "/applications/ashby#essays", watch: null },
];
const agents: T.Agents = {
  paused: false,
  pausedAt: null,
  down: false,
  tasks: 3,
  now: lines,
  sending: [{ id: "m-ashby", subject: "Application fee waiver, Ada Okafor", to: "Ashby admissions", at: at("07:54") }],
  done: [
    { id: "d1", at: at("07:44"), by: "Letters", text: "Asked Ashby to waive its $120 fee. The email goes at 8:54", school: as, href: "/messages?t=ashby" },
    { id: "d2", at: at("06:44"), by: "Forms", text: "Stopped at Halden's form for your country of birth", school: ht, href: "/applications/halden#questions" },
    { id: "d3", at: at("06:02"), by: "Search", text: "Checked 14 programmes, kept one: Harbourview", school: hb, href: "/shortlist" },
    { id: "d4", at: at("16:05", "2026-12-21"), by: "Forms", text: "Sent Northfield with your signature", school: no, href: "/applications/northfield" },
    { id: "d5", at: at("15:20", "2026-12-21"), by: "Letters", text: "Northfield waived its $75 fee", school: no, href: "/messages?t=northfield" },
  ],
};

// ---- home ----
const next: T.Ask[] = [
  ask({ key: "ask:halden", kind: "ask", title: "Add your country of birth", body: "Halden's form needs it", action: "Answer", href: "/applications/halden#questions", minutes: 1, urgent: true, school: ht, applicationId: "halden", deadline: "2026-12-29", days: 7 }),
  ask({ key: "reply:eastmere", kind: "reply", title: "Pick an interview time", body: "Eastmere wants to meet you", action: "Pick a time", href: "/messages?t=eastmere", minutes: 2, urgent: true, school: ea, applicationId: "eastmere" }),
  ask({ key: "setup:degree", kind: "document", title: "Scan your degree certificate", body: "Every school asks for it", action: "Scan it", href: "/documents", minutes: 2 }),
];
const home: T.Home = {
  today,
  name: "Ada",
  initials: "AO",
  state: "busy",
  lead: ask({ key: "approve:kingsbridge", kind: "approve", title: "Read and sign Kingsbridge", body: "Two essays, then your signature.", action: "Read it", href: "/applications/kingsbridge#essays", minutes: 10, urgent: true, school: kb, applicationId: "kingsbridge", deadline: "2026-12-31", days: 9 }),
  next,
  more: 0,
  decisions: [],
  agents: { count: 3, tasks: 3, paused: false, pausedAt: null, down: false, lines },
  finding: null,
  fresh: { programmes: [{ id: "harbourview", school: hb, programme: "Management in Analytics", fit: 8, chance: { band: "likely", line: "You meet the grade and English rules." }, deadline: "2027-02-15" }], awards: [{ id: "aldermere", name: "Aldermere Scholarship", amount: "Full costs", deadline: "2027-01-06" }], upcoming: 3 },
  deadlines: [due(ht, "2026-12-29", "packet_approved"), due(kb, "2026-12-31", "ready_for_review"), due(co, "2027-01-03", "preparing"), due(as, "2027-01-11", "preparing"), due(ri, "2027-01-22", "packet_approved")],
  journey: { stage: "apply", label: "Apply", title: "Writing and signing", done: 3, total: 10 },
  move: null,
  report: { id: "w51", headline: "Two sent, three replies", weekOf: "2026-12-15", at: at("06:00", "2026-12-21") },
  credits: { balance: 35, held: 50, pro: false },
  unread: { messages: 1, updates: 3 },
  nudge: null,
  counts: { applications: 7, stopped: 0 },
};
const homeQuiet: T.Home = {
  ...home,
  state: "quiet",
  lead: null,
  next: [], // nothing waits, so nothing counts on the app's icon: what it offers instead is the page's own
  unread: { messages: 0, updates: 0 },
};
const homeFirst: T.Home = {
  ...home,
  state: "first_night",
  lead: null,
  next: [ask({ key: "setup:transcript", kind: "document", title: "Add your transcript", body: "It sharpens every match", action: "Add it", href: "/documents", minutes: 2 })],
  agents: { count: 1, tasks: 4, paused: false, pausedAt: null, down: false, lines: [{ key: "discover", kind: "search", title: "Reading programme pages", detail: "Canada, the UK, the US and Europe", school: null, href: "/shortlist", watch: null }] },
  finding: { planning: false, places: ["Canada", "the UK", "the US", "Europe"], regions: 4, regionsLeft: 3, programmes: 26, programmesDone: 9 },
  fresh: { programmes: [], awards: [], upcoming: 0 },
  deadlines: [],
  journey: { stage: "shortlist", label: "Shortlist", title: "Finding your programmes", done: 1, total: 10 },
  report: null,
  credits: { balance: 25, held: 0, pro: false },
  unread: { messages: 0, updates: 0 },
  counts: { applications: 0, stopped: 0 },
};
const homePaused: T.Home = { ...home, state: "paused", agents: { count: 0, tasks: 0, paused: true, pausedAt: at("20:40", "2026-12-21"), down: false, lines: [] }, counts: { applications: 7, stopped: 5 } };

const journey: T.Journey = {
  done: 3,
  current: "apply",
  destination: null,
  task: { id: "approve:kingsbridge", title: "You're at writing and signing", why: "Kingsbridge is ready to read", minutes: 10, href: "/applications/kingsbridge#essays", cta: "Read it" },
  stages: (
    [
      // the sentence is as long as the server's own (lib/journey-map), so a page that would print it on the map shows up here
      ["profile", "Profile", "Your answers", "Everything application forms ask for is on file.", "94% done", "done", 0],
      ["shortlist", "Shortlist", "Shortlist", "7 programmes waiting to be started, each checked on the school's own pages.", "7 chosen from 14", "done", 0],
      ["apply", "Apply", "Write and sign", "5 applications being written or going in, 2 waiting on you. 2 are in the US, where new student visas for nationals of Nigeria are suspended.", "2 wait for you", "current", 2],
      ["submitted", "Sent", "Sent", "2 applications waiting for a decision. Your agents read school emails for decisions.", "2 of 7", "current", 0],
      ["admitted", "Offers", "A yes", "When a school admits you, confirm it here with the school's email or the letter. Already admitted somewhere? Add the letter.", "First answers in March", "todo", 0],
      ["funding", "Money", "Money", "Scholarships, assistantships and a better aid offer, once an admission is confirmed.", "Opens after a yes", "todo", 0],
      ["visa", "Visa", "Visa", "Passport, money and the visa itself. Start before the offer: each one takes weeks.", "Start before the offer", "todo", 0],
      ["fees", "Deposit", "Deposit", "Paid on the school's own payment page. Keep every receipt: visa officers can ask for them.", "Opens after a yes", "todo", 0],
      ["travel", "Travel", "Flight and housing", "Somewhere to live, then the flight once the visa is granted.", "Opens after a yes", "todo", 0],
      ["arrival", "Arrival", "First day", "Arriving and registering at your school.", "September 2027", "todo", 0],
    ] as const
  ).map(([id, label, title, summary, brief, state, attention]) => ({ id, label, title, summary, brief, state, attention, href: null, cta: null, items: [], steps: [] })),
  ahead: [
    {
      id: "canada",
      country: "Canada",
      visa: "Canadian study permit",
      start: "early September 2027",
      money: { amount: "CA$23,448", usd: 16200, note: "For one person for a year, on top of tuition and travel.", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html" },
      steps: [
        { key: "visa.passport", title: "Check your passport lasts your whole programme", detail: "Add its expiry date and your agents check it. Renewals take weeks.", day: "2027-04-20", when: "Now", href: "/profile/chapters/basics", away: false, cta: "Add the expiry date" },
        { key: "visa.funds", title: "Have CA$23,448 ready to show", detail: "For living costs. Your first year's unpaid tuition comes on top.", day: "2027-04-27", when: "By late April", href: null, away: false, cta: null },
        { key: "visa.doc", title: "Get your letter of acceptance (and a provincial attestation letter if your programme needs one)", detail: null, day: "2027-05-18", when: "By mid May", href: null, away: false, cta: null },
        { key: "visa.apply", title: "Apply for the study permit online", detail: "Plan on about 3 weeks for an appointment and 8 weeks to decide. The official page has today's times.", day: "2027-05-18", when: "By mid May", href: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html", away: true, cta: "Official page" },
        { key: "visa.granted", title: "Have your decision", detail: null, day: "2027-08-03", when: "By early August", href: null, away: false, cta: null },
        { key: "start", title: "Your course starts", detail: null, day: "2027-09-07", when: "Around early September", href: null, away: false, cta: null },
      ],
      blocked: null,
      free: false,
    },
    { id: "us", country: "the United States", visa: "F-1 student visa", start: "late August 2027", money: null, steps: [], blocked: "New US student visas for nationals of Nigeria have been suspended since 1 January 2026 under a presidential proclamation.", free: false },
  ],
};

const updates: T.Updates = {
  items: [
    { id: "u1", kind: "reply", title: "They want to interview you", body: "Eastmere University", href: "/messages?t=eastmere", action: "Pick a time", urgent: true, at: at("07:12"), read: false, school: ea },
    { id: "u2", kind: "question", title: "Halden needs one answer", body: "Your country of birth, on page 2", href: "/applications/halden#questions", action: "Answer", urgent: true, at: at("06:44"), read: false, school: ht },
    { id: "u3", kind: "shortlist", title: "Harbourview is a new match", body: "Fit 8 of 10, closes 15 February", href: "/applications/harbourview", action: "See it", urgent: false, at: at("06:02"), read: false, school: hb },
    { id: "u4", kind: "report", title: "Your week is ready to read", body: "Two sent, three replies", href: "/reports/w51", action: "Read it", urgent: false, at: at("06:00"), read: false, school: null },
    { id: "u5", kind: "submitted", title: "Sent to Northfield", body: "With four documents, two essays", href: "/applications/northfield", action: null, urgent: false, at: at("16:05", "2026-12-21"), read: true, school: no },
    { id: "u6", kind: "waiver", title: "Northfield waived its $75 fee", body: "Your agents asked on Thursday", href: "/messages?t=northfield", action: null, urgent: false, at: at("15:20", "2026-12-21"), read: true, school: null },
    { id: "u7", kind: "document", title: "Your transcript is read", body: "4.21 out of 5, ready for every form", href: "/documents", action: null, urgent: false, at: at("10:30", "2026-12-18"), read: true, school: null },
  ],
};

// ---- applications ----
const pass = (school: School, programme: string, status: string, who: Pass["who"], line: string, deadline: string | null, o: Partial<Pass> = {}): Pass => ({ id: school.id, school, programme, award: false, status, who, line, deadline, days: deadline ? days(deadline) : null, sentAt: null, page: null, steps: { at: 0, part: 0 }, action: null, tilt: null, ...o });
const applications: T.Applications = {
  today,
  paused: false,
  blocked: 0,
  items: [
    pass(ht, "MSc Technology Management", "packet_approved", "you", "One question left", "2026-12-29", { action: { label: "Answer it", href: "/applications/halden#questions" } }),
    pass(kb, "MBA", "ready_for_review", "you", "Ready to sign", "2026-12-31", { action: { label: "Read it", href: "/applications/kingsbridge#essays" } }),
    pass(co, "MSc Management", "preparing", "agents", "Checking your essays", "2027-01-03"),
    pass(as, "MBA", "preparing", "agents", "Writing essay two", "2027-01-11"),
    pass(ri, "MBA", "packet_approved", "agents", "Form page 4 of 7", "2027-01-22", { page: { at: 4, of: 7 } }),
    pass(ea, "MBA", "interview", "you", "Wants to meet you", null, { sentAt: at("11:00", "2026-12-15"), action: { label: "Pick a time", href: "/messages?t=eastmere" } }),
    pass(no, "MBA", "submitted", "school", "Decides by April", null, { sentAt: at("16:05", "2026-12-21") }),
  ],
  counts: { all: 7, you: 2, agents: 3, school: 2, done: 0 },
};

const essays: T.Application["essays"] = [
  { id: "kb-goals", title: "Career goals", kind: "essay", words: 487, limit: 500, opening: "I sell what others choose to build. I'd like to choose.", state: "approved", lines: 0, asks: 0 },
  { id: "kb-why", title: "Why this programme", kind: "essay", words: 412, limit: 500, opening: "In 2021 a trader in Yaba market lost a day's sales", state: "ready", lines: 0, asks: 0 },
];
const docRow = (id: string, label: string, state: T.DocRow["state"], detail?: string, kind: string | undefined = id): T.DocRow => ({ id, label, unlocks: "", state, detail, kind });
const rows: T.DocRow[] = [docRow("cv", "CV", "done", "okafor-cv.pdf"), docRow("transcript", "Transcript", "done", "eastgate-transcript.pdf"), docRow("reference_letter", "One reference", "done", "From Femi Adeyemi"), docRow("degree_certificate", "Degree certificate", "missing", "Scan it"), { ...docRow("reference_two", "Dr Bello's reference", "agents", "Asked on Friday", "reference_letter"), alt: { label: "Remind", href: "/messages?m=m-bello" } }];
const step = (key: string, label: string, who: T.PlanStep["who"], state: T.PlanStep["state"], detail?: string): T.PlanStep => ({ key, label, who, state, detail });
const steps = (n: number): T.PlanStep[] => [step("plan", "Your angle", "agents", "done"), step("essays", "Two essays", "agents", "done"), step("read", "You read them", "you", "now", "One left"), step("sign", "You sign", "you", "next"), step("form", "Agents fill in the form", "agents", "next"), step("sent", "It's in", "school", "next")].map((x, i) => ({ ...x, state: i < n ? "done" : i === n ? "now" : "next" }) as T.PlanStep);
const application: T.Application = {
  id: "kingsbridge",
  today,
  school: kb,
  programme: "MBA",
  degree: "MBA",
  award: false,
  url: "https://kingsbridge.example/mba",
  status: "ready_for_review",
  who: "you",
  headline: "Read the last essay, then sign",
  line: "Sign, and your agents send it today. Kingsbridge decides by 15 March.",
  action: { label: "Read the last essay", href: "/applications/kingsbridge#essays" },
  deadline: { date: "2026-12-31", days: 9, state: "set", like: null },
  closed: null,
  decision: null,
  sentAt: null,
  signedAt: null,
  essays,
  lock: "open",
  plan: { angle: "The dealmaker who's ready to decide what gets built", ready: true },
  planning: false,
  answers: 41,
  documents: { done: 3, total: 5, missing: 2, rows },
  fee: { usd: 90, waiver: null, waived: null, way: "form", said: "A fee waiver can be requested on the payment page." },
  questions: [],
  form: null,
  door: null,
  credits: null,
  sign: false,
  basics: [],
  steps: steps(2),
  told: [],
  mail: { thread: "kingsbridge", sent: 1, replies: 1, unread: 0, toRead: 0 },
  letter: null,
  admission: null,
  calendar: true,
  shareable: true,
  name: "Ada Okafor",
};
const form = (o: Partial<NonNullable<T.Application["form"]>>): NonNullable<T.Application["form"]> => ({
  state: "running",
  sentence: "Your agents are filling in the form.",
  stages: [
    { key: "portal", label: "Found their form", state: "done" },
    { key: "account", label: "Your account on their site", state: "done" },
    { key: "form", label: "Putting your answers in", state: "now", detail: "section 3 of 6" },
    { key: "documents", label: "Your documents", state: "next" },
    { key: "pay", label: "A last check", state: "next" },
    { key: "submitted", label: "Sent, with your signature", state: "next" },
  ] as NonNullable<T.Application["form"]>["stages"],
  page: { at: 3, of: 6 },
  ours: false,
  yours: false,
  reason: null,
  paused: false,
  pausedAll: false,
  where: "cloud",
  onDevice: false,
  url: "https://apply.kingsbridge.example",
  at: at("07:46"),
  account: null,
  missing: [],
  mail: true,
  ...o,
});
const app = (school: School, programme: string, status: string, o: Partial<T.Application>): T.Application => ({ ...application, id: school.id, school, programme, status, degree: programme, plan: { angle: null, ready: true }, url: `https://${school.id}.example`, action: null, mail: null, ...o });
const signedEssays = essays.map((e) => ({ ...e, id: `${e.id}-x`, state: "approved" as const }));
const apps: T.Application[] = [
  application,
  app(ht, "MSc Technology Management", "packet_approved", {
    who: "you",
    headline: "Halden asks one more thing",
    line: "Its site only trusts your own device, so your agents finish the form in the app. You press Submit.",
    action: { label: "Answer it", href: "/applications/halden#questions" },
    deadline: { date: "2026-12-29", days: 7, state: "set", like: null },
    signedAt: at("18:20", "2026-12-20"),
    lock: "signed",
    essays: signedEssays,
    fee: { usd: null, waiver: null, waived: null, way: "unknown", said: null },
    questions: [{ id: "q-birth", school: "Halden Technical University", question: "Where were you born?", kind: "choice", options: ["Nigeria", "Ghana", "United Kingdom", "Another country"], applicationId: "halden" }],
    form: form({ state: "needs_you", reason: "blocked", yours: true, where: "phone", onDevice: true, page: { at: 2, of: 6 }, url: "https://apply.halden.example" }),
    steps: steps(4),
  }),
  app(co, "MSc Management", "preparing", { who: "agents", headline: "Your essays are being checked", line: "Every claim is checked against your profile before you read it.", deadline: { date: "2027-01-03", days: 12, state: "set", like: null }, essays: essays.map((e, i) => ({ ...e, id: `co-${i}`, title: i ? "A team you led" : "Why Corran", state: "checking" as const })), fee: { usd: 60, waiver: null, waived: null, way: "unknown", said: null }, steps: steps(1) }),
  app(as, "MBA", "preparing", { who: "agents", headline: "Your second essay is being written", line: "Your agents are using the story you added last night.", deadline: { date: "2027-01-11", days: 20, state: "set", like: null }, essays: [{ ...essays[1], id: "as-0", title: "A problem you solved", state: "ready" as const }, { ...essays[1], id: "as-1", title: "A team that taught you something", words: 0, opening: null, state: "working" as const }], fee: { usd: 120, waiver: "requested", waived: null, way: "unknown", said: null }, steps: steps(1) }),
  app(ri, "MBA", "packet_approved", { who: "agents", headline: "Page 4 of 7 on Rivenhall's form", line: "Your agents are filling in your work experience.", signedAt: at("19:05", "2026-12-21"), lock: "signed", deadline: { date: "2027-01-22", days: 31, state: "set", like: null }, essays: signedEssays, form: form({ page: { at: 4, of: 7 }, url: "https://apply.rivenhall.example" }), steps: steps(4) }),
  app(ea, "MBA", "interview", { who: "you", headline: "Eastmere wants to meet you", line: "Thirty minutes by video with Maria Alvarez, from admissions.", action: { label: "Pick a time", href: "/messages?t=eastmere" }, sentAt: at("11:00", "2026-12-15"), signedAt: at("10:41", "2026-12-14"), lock: "sent", deadline: { date: null, days: null, state: "set", like: null }, essays: signedEssays, fee: { usd: 0, waiver: null, waived: null, way: "unknown", said: null }, mail: { thread: "eastmere", sent: 1, replies: 1, unread: 1, toRead: 0 }, steps: steps(6) }),
  app(no, "MBA", "submitted", { who: "school", headline: "Northfield has it", line: "They decide by April. We'll tell you the moment they do.", sentAt: at("16:05", "2026-12-21"), signedAt: at("16:03", "2026-12-21"), lock: "sent", deadline: { date: null, days: null, state: "set", like: null }, essays: signedEssays, fee: { usd: 75, waiver: "granted", waived: 75, way: "unknown", said: null }, mail: { thread: "northfield", sent: 1, replies: 1, unread: 0, toRead: 0 }, steps: steps(6) }),
];
// after "Seal it": the same application on its way, and in
const sending: T.Application = { ...application, status: "packet_approved", who: "agents", headline: "On its way to Kingsbridge", line: "About 4 minutes. You can close the app: we'll tell you when it's in.", action: null, lock: "signed", signedAt: at("07:40"), essays: signedEssays, form: form({}), steps: steps(4) };
const sent: T.Application = { ...application, status: "submitted", who: "school", headline: "Kingsbridge has it", line: "They decide by 15 March.", action: null, lock: "sent", decision: { from: "2027-03-15", to: "2027-03-15" }, sentAt: at("07:49"), signedAt: at("07:40"), essays: signedEssays, form: form({ state: "submitted", page: null, stages: form({}).stages.map((x) => ({ ...x, state: "done" })) }), steps: steps(6) };

const essayText = `In 2021 a trader in Yaba market lost a day's sales because her card machine went quiet for six hours. I ran partnerships at the company behind it.

We found her a backup line. By the next rainy season 340 merchants had one. It switches on by itself, and she has not called me since.

I know how to win partners. What I can't yet do is decide which product deserves them. That is what I'm coming to Kingsbridge to learn.`;
const essay: T.Essay = {
  id: "kb-why",
  applicationId: "kingsbridge",
  school: kb,
  programme: "MBA",
  at: 2,
  of: 2,
  title: "Why this programme, and why now?",
  prompt: "Why this programme, and why now?",
  text: essayText,
  words: 412,
  limit: 500,
  state: "ready",
  version: 3,
  lock: "open",
  check: {
    passed: true,
    summary: "Every claim checks out",
    claims: 0,
    strong: true,
    cut: [],
    facts: [
      { text: "In 2021", from: "Your story, The day the card machines went quiet" },
      { text: "I ran partnerships", from: "Your CV, Partnerships Lead at Marketlane since March 2019" },
      { text: "340 merchants had one", from: "Your story, 340 merchants in nine months" },
    ],
    suggestions: [{ text: "Name a product choice you'd make differently today.", serious: false, about: "decide which product deserves them" }],
  },
  versions: [
    { version: 3, by: "agents", at: at("06:10"), words: 412, text: essayText, approved: false, asked: null },
    { version: 2, by: "agents", at: at("19:40", "2026-12-21"), words: 421, text: essayText.replace("In 2021 a trader in Yaba market lost a day's sales because her card machine went quiet for six hours. I ran partnerships at the company behind it.", "For six hours in 2021, a trader in Yaba market couldn't sell a thing. My company's card machine had gone quiet."), approved: false, asked: null },
    { version: 1, by: "agents", at: at("12:05", "2026-12-20"), words: 498, text: essayText, approved: false, asked: null },
  ],
  next: null,
  last: true,
};
// the same one after "a shorter opening"
const essayShort: T.Essay = {
  ...essay,
  id: "kb-short",
  version: 4,
  words: 403,
  text: essayText.replace("In 2021 a trader in Yaba market lost a day's sales because her card machine went quiet for six hours. I ran partnerships at the company behind it.", "For six hours in 2021, a trader in Yaba market couldn't sell a thing. My company's card machine had gone quiet."),
  versions: [{ ...essay.versions[0], version: 4, at: at("07:42"), words: 403, text: "", asked: "a shorter opening" }, ...essay.versions],
};
essayShort.versions[0].text = essayShort.text;
const essayGoals: T.Essay = {
  ...essay,
  id: "kb-goals",
  at: 1,
  title: "Career goals",
  prompt: "What do you want to do after your MBA?",
  text: "I sell what others choose to build. I'd like to choose.\n\nIn nine months my team of six signed 340 merchants to a backup payment line. We were good at it because we knew every trader by name. But each quarter the product arrived finished, and my job was to make it fit.\n\nAfter Kingsbridge I want to manage a payments product from its first sketch. Later I'd like to run a payments company across West Africa.",
  words: 487,
  state: "approved",
  check: { passed: true, summary: "Every claim checks out", claims: 0, strong: true, cut: [], facts: [{ text: "signed 340 merchants", from: "Your story, 340 merchants in nine months" }], suggestions: [] },
  next: { id: "kb-why", title: "Why this programme" },
  last: false,
};

const answer = (key: string, label: string, value: string, href: string | null = "/profile?tab=details"): T.AnswerGroup["rows"][number] => ({ key, label, value, href, look: false });
const groups: T.AnswerGroup[] = [
  { id: "you", title: "About you", rows: [answer("full_name", "Full name", "Ada Chiamaka Okafor"), answer("date_of_birth", "Date of birth", "14 March 1994"), answer("citizenship", "Citizenship", "Nigeria"), answer("email", "Email", "ada@example.com"), answer("phone", "Phone", "+234 800 000 0000"), answer("address", "Home address", "12 Palm Close, Yaba, Lagos")] },
  { id: "studies", title: "Your studies", rows: [answer("university", "University", "Eastgate University", "/profile?tab=experience"), answer("degree", "Degree", "BSc Economics", "/profile?tab=experience"), answer("grade", "Final average", "4.21 out of 5.00", "/profile?tab=experience"), answer("english", "English", "Taught in English", "/profile?tab=experience")] },
  { id: "work", title: "Work experience", rows: [answer("job", "Job title", "Partnerships Lead", "/profile?tab=experience"), answer("start", "Started", "March 2019", "/profile?tab=experience"), answer("achievement", "Achievement", "Signed 340 merchants to a backup line", "/profile?tab=experience")] },
  { id: "money", title: "Paying for it", rows: [answer("funds", "How will you pay?", "Aid, savings and a sponsor", "/profile?tab=chapters")] },
];
const packet: T.Packet = {
  id: "kingsbridge",
  school: kb,
  programme: "MBA",
  status: "ready_for_review",
  signedAt: null,
  counts: { essays: 2, answers: 41, documents: 5 },
  essays,
  look: [
    { key: "years", label: "Years of full-time work", value: "Nine", href: "/profile?tab=experience", look: true },
    { key: "others", label: "Other schools you've applied to", value: "Six, named", href: "/profile?tab=chapters", look: true },
    { key: "funds", label: "How will you pay?", value: "Aid, savings and a sponsor", href: "/profile?tab=chapters", look: true },
  ],
  groups,
  documents: rows,
  referees: [{ id: "femi", name: "Femi Adeyemi" }, { id: "bello", name: "Dr Bello" }],
  missing: [],
  basics: [],
  attestation: ATTESTATION,
  name: "Ada Okafor",
  left: 0,
  noEssays: null,
  closed: null,
  saves: null,
};
// two that can't be signed yet: what every form asks for on its first page isn't in, and a round that has closed
const packetShort: T.Packet = {
  ...packet, id: "corran", school: co, programme: "MSc Management", name: null, counts: { essays: 1, answers: 0, documents: 2 },
  basics: [["legal_first_name", "Legal first name", "text", "Exactly as on your passport", "Ada"], ["legal_last_name", "Legal last name (surname)", "text", null, "Okafor"], ["date_of_birth", "Date of birth", "date", null, null], ["phone", "Phone (with country code)", "tel", null, null], ["address_line1", "Address line 1", "text", null, null], ["city", "City", "text", null, null]]
    .map(([key, label, kind, hint, start]) => ({ key: key!, label: label!, kind: kind as T.DetailKind, options: [], hint, needed: true, start })),
};
const packetUnread: T.Packet = { ...packet, id: "halden", school: ht, essays: essays.map((e) => ({ ...e, state: "ready" as const })), left: 2 };
const packetClosed: T.Packet = { ...packet, id: "ashby", school: as, programme: "MBA", closed: { line: "Ashby University's deadline for your start passed on 15 December 2026. Its next start, Spring 2028, takes applications until 1 April 2027.", next: { date: "2027-04-01", start: "Spring 2028" } } };
const plan: T.Plan = {
  id: "kingsbridge",
  school: kb,
  programme: "MBA",
  angle: "The dealmaker who's ready to decide what gets built",
  brief: "## Three stories carry it\n\n1. **The day the card machines went quiet.** Essay 2. You saw it coming first\n2. **340 merchants in nine months.** Essay 1. You can win a market\n3. **The product you couldn't stop.** Essay 1. Why you want the other seat\n\n## They'll wonder\n\nWhy an MBA after nine years? Because the next job decides products, and nobody hires you for it from sales.\n\n## Kept out on purpose\n\nYour 2018 move between teams. It raises a question the essays can't answer in 500 words.",
  funding: null,
  fee: "Kingsbridge waives the fee when it's hard to pay, and usually answers within three days.",
  working: false,
  lock: "open",
};
const receipt: T.Receipt = {
  id: "northfield",
  school: no,
  programme: "MBA",
  status: "submitted",
  sentAt: at("16:05", "2026-12-21"),
  signedAt: at("16:03", "2026-12-21"),
  pages: 6,
  groups,
  essays: [{ id: "no-why", title: "Why Northfield?", words: 498, limit: 500 }, { id: "no-back", title: "A decision you'd take back", words: 391, limit: 400 }],
  files: [{ label: "CV", name: "okafor-cv.pdf", id: "cv" }, { label: "Transcript", name: "eastgate-transcript.pdf", id: "transcript" }, { label: "Reference", name: "From Femi Adeyemi", id: null }],
  fee: { usd: 75, waiver: "granted", waived: 75 },
  number: "NF-27-04418",
  history: [
    { id: "h1", at: at("16:05", "2026-12-21"), text: "Sent, with your signature", detail: null },
    { id: "h2", at: at("15:52", "2026-12-21"), text: "Essays and documents went in", detail: null },
    { id: "h3", at: at("15:47", "2026-12-21"), text: "You changed one answer", detail: "Years at your address. Your agents use the new one everywhere now" },
    { id: "h4", at: at("15:20", "2026-12-21"), text: "Northfield waived its $75 fee", detail: null },
    { id: "h5", at: at("15:04", "2026-12-21"), text: "Your agents opened the form", detail: null },
  ],
  pdf: "/api/applications/northfield/record",
};

// ---- shortlist ----
const match = (school: School, programme: string, degree: string, fit: number, date: string, usd: number, o: Partial<T.Match> = {}): T.Match => ({ id: school.id, programId: `p-${school.id}`, school, region: null, programme, degree, status: "shortlisted", tier: null, fit, chance: { band: "likely", line: "You meet the grade and English rules.", few: false, parts: [{ topic: "grades", state: "met", title: "Your grades are enough", detail: "They ask for a GPA of 3.0. Yours: 3.6 out of 4." }, { topic: "english", state: "met", title: "Your IELTS 7.5 is enough", detail: "They ask for 7." }, { topic: "test", state: "met", title: "No GRE or GMAT", detail: null }, { topic: "money", state: "open", title: "Full funding", detail: "We haven't found any here yet." }] }, deadline: { date, days: days(date), note: null }, tuition: { usd, per: "year" }, funding: null, noEnglishTest: true, freeToApply: false, own: false, check: null, checks: 0, line: null, ...o });
const mHb = match(hb, "Management in Analytics", "Master of Management", 8, "2027-02-15", 31_000, { funding: "likely", region: "canada" });
const award = (id: string, name: string, sponsor: string, amount: string, deadline: string, o: Partial<T.Award> = {}): T.Award => ({ id, name, sponsor, amount, countries: [], levels: ["masters"], deadline, days: days(deadline), fit: null, status: null, label: "Not started", applicationId: null, won: null, ...o });
const awards: T.Award[] = [
  award("aldermere", "Aldermere Scholarship", "UK", "Full costs for a master's or PhD in the UK", "2027-01-06"),
  award("lindqvist", "Lindqvist Award", "Sweden", "Sweden, full tuition", "2027-01-15"),
  award("meridian", "Meridian Joint Master's", "Europe", "Europe, three courses fit you", "2027-02-01"),
  award("baobab", "Baobab Scholars", "Several countries", "Several countries, fully funded", "2027-03-01"),
];
const regions = [{ id: "canada", name: "Canada" }, { id: "uk", name: "UK" }, { id: "us", name: "USA" }, { id: "europe", name: "Europe" }];
const shortlist: T.Shortlist = {
  today,
  finding: null,
  failed: 0,
  programmes: [mHb, match(nk, "MSc Digital Finance", "MSc", 7, "2027-03-02", 14_500, { region: "europe", freeToApply: true, funding: "possible" }), match(sg, "MSc Payments and Policy", "MSc", 6, "2027-02-28", 22_000, { region: "uk", checks: 1, check: "It wants \"two years in finance\". Yours are in payments, so your agents wrote to ask.", funding: "possible" })],
  dropped: [],
  awards,
  won: { applied: 0, awarded: 0, awardedUsd: 0 },
  auto: false,
  regions,
};
const programme: T.Programme = {
  ...mHb,
  programme: "Master of Management in Analytics",
  place: "Harbourview, Canada",
  ranking: null,
  months: 16,
  costs: null,
  fundingLine: "Up to full",
  fundingWhy: "Harbourview funds a third of its international students",
  why: ["Your 4.21 out of 5 is above the 3.5 they ask for", "They take a letter in place of IELTS"],
  toCheck: ["Most students have a GMAT. You plan yours for January"],
  angle: null,
  asks: { documents: [docRow("cv", "CV and transcript", "done", "In"), docRow("essays", "Two essays", "agents", "Your agents draft them"), docRow("degree_certificate", "Degree certificate", "missing", "Scan it")], test: "GMAT helps, but isn't required", testNote: null, english: "No test needed", englishNote: "Your degree was in English", fee: 80, waiver: "They waive it on request" },
  after: "You can stay and work for up to three years after a master's.",
  rounds: [{ name: "Round 2", date: "2027-02-15", days: days("2027-02-15"), funding: true }],
  awards: [{ name: "Harbourview Entrance Award", amount: "Up to full tuition", url: null }],
  url: "https://harbourview.example/analytics",
  checkedAt: at("06:02"),
  sources: ["https://harbourview.example/analytics", "https://harbourview.example/fees"],
  cost: { credits: 10, balance: 35, enoughFor: 3, free: false, locked: false },
  share: { url: "https://tryivyward.com/s/harbourview", title: "Management in Analytics, Harbourview" },
};
const scholarship: T.Scholarship = {
  ...awards[0],
  why: ["Open to every country outside the UK", "They look for leaders who improve other people's lives. Your traders' story does that"],
  eligibility: "You also need an offer from a UK university",
  openTo: true,
  covers: ["Fees", "Living costs", "Flights"],
  needs: ["One essay, 500 words", "A third reference"],
  documents: ["Transcript", "Two references"],
  places: 40,
  url: "https://aldermere.example",
  checkedAt: at("06:02"),
  page: null,
  auto: false,
  cost: { credits: 10, balance: 35 },
};

// ---- messages ----
const talk = (school: School, title: string, detail: string | null, time: string, o: Partial<T.Messages["items"][number]> = {}): T.Messages["items"][number] => ({ id: school.id, school, name: school.name, applicationId: school.id, title, detail, at: time, unread: false, count: 1, incoming: true, sending: null, draft: null, action: null, replies: 1, ...o });
const messages: T.Messages = {
  items: [
    talk(ea, "We'd like to meet you by video", null, at("07:12"), { unread: true, action: { text: "Pick a time", due: "2027-01-05" } }),
    talk(as, "Fee waiver, to Ashby", "Sends in 8 minutes", at("07:44"), { incoming: false, replies: 0, sending: { id: "m-ashby", at: at("07:54"), purpose: "fee_waiver" } }),
    talk(no, "Your $75 fee is waived", "Your agents finished the form with it", at("15:20", "2026-12-21")),
    talk(kb, "Yes, you're considered for merit aid", "You don't need to do anything", at("13:10", "2026-12-18")),
    talk(ri, "A letter works in place of IELTS", "The email to your university is ready", at("09:32", "2026-12-17"), { draft: { id: "m-proof", purpose: "english_letter", failed: false } }),
  ],
  counts: { all: 5, you: 1, drafts: 1, replies: 4, sent: 1 },
  mail: { connected: true, email: "ada@example.com", broken: false, canSend: true },
  paused: false,
};
const letter = (o: Partial<T.Letter> & Pick<T.Letter, "id" | "body" | "at">): T.Letter => ({ mine: false, from: null, email: null, subject: null, meaning: null, status: "received", sendsAt: null, purpose: null, action: null, error: null, ...o });
const talkOf = (school: School, o: Partial<T.Talk>): T.Talk => ({ id: school.id, replyTo: school.id, threads: [school.id], school, name: school.name, contact: `${school.short} admissions`, application: { id: school.id, status: "submitted", programme: "MBA", deadline: null }, canSend: true, messages: [], dates: [], asks: [], did: [], ...o });
const talks: T.Talk[] = [
  talkOf(ea, {
    contact: "Maria Alvarez",
    application: { id: "eastmere", status: "interview", programme: "MBA", deadline: null },
    messages: [letter({ id: "l-ea", from: "Maria Alvarez", email: "admissions@eastmere.example", subject: "Your MBA interview", body: "Dear Ada,\n\nWe enjoyed reading your application and would like to meet you by video for thirty minutes.\n\nCould you do Thursday 7 January at 15:00, Friday 8 January at 14:00 or Tuesday 12 January at 16:00, Lagos time?\n\nBest wishes,\nMaria Alvarez\nMBA admissions", meaning: "Thirty minutes by video with Maria Alvarez, from admissions. Which time suits you?", at: at("07:12"), action: { text: "Pick a time", due: "2027-01-05" } })],
    dates: [["14:00", "2027-01-07"], ["13:00", "2027-01-08"], ["15:00", "2027-01-12"]].map(([time, day]) => ({ title: "Interview, 30 minutes", at: at(time, day), done: false, note: null })),
  }),
  talkOf(no, {
    messages: [
      letter({ id: "l-no2", from: "Northfield admissions", email: "admissions@northfield.example", subject: "Your application fee", body: "Dear Ada,\n\nWe're happy to waive your application fee. Your account shows a balance of $0, and you can submit whenever you're ready.\n\nGood luck,\nThe admissions team", meaning: "Northfield waived your $75 fee", at: at("15:20", "2026-12-21") }),
      letter({ id: "l-no1", mine: true, from: "Ada Okafor", email: "ada@example.com", subject: "Application fee waiver, Ada Okafor", body: "Dear admissions team,\n\nI'm applying to your MBA for September 2027. The $75 fee is close to a week of my pay in Lagos. Would you consider waiving it?\n\nThank you,\nAda Okafor", at: at("10:05", "2026-12-17"), status: "sent", purpose: "fee_waiver" }),
    ],
    did: [{ id: "x1", text: "Finished the form and sent it", at: at("16:05", "2026-12-21") }],
  }),
  talkOf(kb, { messages: [letter({ id: "l-kb", from: "Kingsbridge admissions", email: "mba@kingsbridge.example", subject: "Merit aid", body: "Dear Ada,\n\nThank you for your question. Every applicant is considered for merit aid. You don't need to do anything.\n\nKingsbridge admissions", meaning: "Yes, you're considered for merit aid", at: at("13:10", "2026-12-18") })] }),
  talkOf(ri, { messages: [letter({ id: "l-ri", from: "Rivenhall admissions", email: "apply@rivenhall.example", subject: "English language requirement", body: "Dear Ada,\n\nA letter from your university saying your degree was taught in English is fine in place of IELTS.\n\nRivenhall admissions", meaning: "A letter works in place of IELTS", at: at("09:32", "2026-12-17") })] }),
  talkOf(as, { messages: [letter({ id: "m-ashby", mine: true, from: "Ada Okafor", email: "admissions@ashby.example", subject: "Application fee waiver, Ada Okafor", body: "Dear admissions team,\n\nI'm applying to your MBA for September 2027. The $120 fee is more than a week of my pay in Lagos. Would you consider waiving it?\n\nI can send my payslip or a letter from my employer if that helps.\n\nThank you,\nAda Okafor", at: at("07:44"), status: "scheduled", sendsAt: at("07:54"), purpose: "fee_waiver" })] }),
];
const draftOf = (id: string, school: School | null, name: string, to: string, subject: string, body: string, purpose: string, o: Partial<T.Draft> = {}): T.Draft => ({ ...letter({ id, mine: true, email: to, subject, body, at: at("07:30"), status: "draft", purpose }), thread: school?.id ?? id, school, name, applicationId: school?.id ?? null, editable: true, canSend: true, credits: ["fee_waiver", "aid_reconsideration", "sponsor_request"].includes(purpose) ? 1 : 0, official: !!school, about: null, byAgents: false, waits: null, ...o });
const drafts: T.Draft[] = [
  draftOf("m-kingsbridge", kb, "Kingsbridge admissions", "mba@kingsbridge.example", "Application fee waiver, Ada Okafor", "Dear admissions team,\n\nI'm applying to your MBA for September 2027. The $90 fee is close to a week of my pay in Lagos. Would you consider waiving it?\n\nI can send my payslip or a letter from my employer if that helps.\n\nThank you,\nAda Okafor", "fee_waiver"),
  draftOf("m-ashby", as, "Ashby admissions", "admissions@ashby.example", "Application fee waiver, Ada Okafor", "Dear admissions team,\n\nI'm applying to your MBA for September 2027. The $120 fee is more than a week of my pay in Lagos. Would you consider waiving it?\n\nI can send my payslip or a letter from my employer if that helps.\n\nThank you,\nAda Okafor", "fee_waiver", { status: "scheduled", sendsAt: at("07:54"), editable: false, credits: 0, byAgents: true, waits: 600 }),
  draftOf("m-proof", null, "Eastgate University registry", "registry@eastgate.example", "A letter about my degree", "Dear Registrar,\n\nI hold a BSc in Economics from Eastgate. Could you send me a short letter saying the whole degree was taught in English?\n\nRivenhall Institute takes it in place of a language test. Their deadline is 22 January, so I'd be grateful to have it by the 15th.\n\nMy transcript is attached. Thank you,\nAda Chiamaka Okafor", "english_letter"),
  draftOf("m-bello", null, "Dr Bello", "bello@eastgate.example", "Your letter for me", "Dear Dr Bello,\n\nI hope you're well, and thank you again for writing for me.\n\nFour schools are waiting for your letter, and the first closes on 29 December. The link they emailed you takes about ten minutes.\n\nIf it helps, I can send you my CV and the grades from your class.\n\nWith thanks,\nAda", "reference_request", { about: "Taught you economics" }),
  draftOf("m-aid", kb, "Kingsbridge financial aid", "aid@kingsbridge.example", "A question about my aid", "Dear Kingsbridge team,\n\nThank you for my offer and for the $12,000. Kingsbridge is my first choice.\n\nAnother school has offered me $18,000 a year. With my savings counted, I'm still $27,000 short for my first year with you. Could you look at my aid again?\n\nI can send their letter, and I'd love to say yes by 15 April.\n\nThank you,\nAda Okafor", "aid_reconsideration"),
  draftOf("m-decline", no, "Northfield admissions", "admissions@northfield.example", "My decision, with thanks", "Dear admissions team,\n\nThank you for offering me a place, and for the $18,000 in aid. I've decided to study somewhere else this autumn.\n\nI hope my place can go to someone on your waitlist.\n\nKind regards,\nAda Okafor", "offer_decline"),
  draftOf("m-stay", as, "Ashby admissions", "admissions@ashby.example", "Still hoping to join you", "Dear admissions team,\n\nThank you for keeping my application open. If a place comes up, I'd still take it.\n\nSince I applied I've sat the GMAT. My score is 655, and the report is attached.\n\nLearning to choose what gets built is still why I want to come to Ashby.\n\nThank you,\nAda Okafor", "loci"),
  draftOf("m-why", ri, "Rivenhall admissions", "apply@rivenhall.example", "A question about my application", "Dear admissions team,\n\nThank you for reading my application. I was sorry not to get a place, and I understand.\n\nIf you're able to share it, what would have made it stronger? I may apply again next year.\n\nKind regards,\nAda Okafor", "feedback_request"),
  draftOf("m-femi", null, "Femi Adeyemi", "femi@marketlane.example", "Kingsbridge, and a question", "Dear Femi,\n\nKingsbridge has offered me a place on its MBA, and I'd like to come back to payments afterwards.\n\nCould our learning budget cover part of the first year? I have $20,000 saved and $12,000 in aid, and I'm $27,000 short.\n\nThank you again for the letter you wrote me. Could we talk this week?\n\nAda", "sponsor_request", { about: "Your manager at Marketlane" }),
  draftOf("m-time", kb, "Kingsbridge admissions", "mba@kingsbridge.example", "Paying my first tuition in two parts", "Dear admissions team,\n\nI've accepted my place on your MBA, and thank you again for the aid.\n\nThe first tuition payment of $13,000 is due on 31 August. Could I pay half then, and the rest on 31 October? I'm waiting on two awards that are decided in September.\n\nThank you,\nAda Okafor", "payment_plan"),
  draftOf("m-january", kb, "Kingsbridge admissions", "mba@kingsbridge.example", "Starting in January instead", "Dear admissions team,\n\nI've accepted my place on your MBA, and thank you again for the aid.\n\nI'm still putting the money together for my first year. Could I start in January 2028 instead, and keep my place and my aid?\n\nThank you,\nAda Okafor", "deferral_request"),
];

// ---- you ----
const kinds: T.DocKind[] = (
  [
    ["cv", "CV or résumé", null],
    ["transcript", "Transcript", "Almost every form asks for it"],
    ["degree_certificate", "Degree certificate", "Every school asks for it"],
    ["test_score", "Test score report", null],
    ["english_letter", "English-medium letter", null],
    ["reference_letter", "Reference letter", null],
    ["passport", "Passport or ID", null],
    ["other", "Something else", null],
  ] as const
).map(([id, label, why]) => ({ id, label, why })) as T.DocKind[];
const seven = [ht, kb, co, as, ri, ea, no];
const documents: T.Documents = {
  documents: [
    { id: "cv", kind: "cv", label: "CV or résumé", name: "okafor-cv.pdf", state: "read", at: at("19:02", "2026-12-01"), type: "application/pdf" },
    { id: "transcript", kind: "transcript", label: "Transcript", name: "eastgate-transcript.pdf", state: "read", at: at("10:30", "2026-12-18"), type: "application/pdf" },
  ] as T.Documents["documents"],
  missing: [
    { id: "degree_certificate", kind: "degree_certificate", label: "Degree certificate", why: "All seven schools ask for it", schools: seven, deadline: "2026-12-29", days: 7, alt: null },
    { id: "english_letter", kind: "english_letter", label: "English-medium letter", why: "Your email is written", schools: [ri], deadline: "2027-01-22", days: 31, alt: { label: "Read", href: "/messages?m=m-proof", letter: "english" } },
    { id: "reference_letter", kind: "reference_letter", label: "Second reference", why: "Dr Bello, asked on Friday", schools: [ht, kb, co, as], deadline: "2026-12-29", days: 7, alt: { label: "Remind", href: "/messages?m=m-bello" } },
  ],
  schools: seven.map((school) => ({ applicationId: school.id, school, done: 3, total: 5 })),
  kinds,
};
const transcript: T.Document = {
  ...documents.documents[1],
  url: null,
  facts: [{ label: "Degree", value: "BSc Economics" }, { label: "Average", value: "4.21 out of 5" }, { label: "Finished", value: "2017" }],
  found: ["BSc Economics", "4.21 out of 5"],
  issues: [],
};
const cv: T.Document = {
  ...documents.documents[0],
  url: null,
  facts: [
    { label: "Work", value: "Partnerships Lead, 2019 to now" },
    { label: "Before that", value: "Partnerships Associate, 2017 to 2019" },
    { label: "Degree", value: "BSc Economics" },
    { label: "Average", value: "4.21 out of 5" },
    { label: "Finished", value: "2016" },
    { label: "Skills", value: "Negotiation, pricing, SQL, French" },
  ],
  found: ["Nine years in payments", "340 merchants signed in nine months", "Economics degree, 4.21 out of 5"],
  issues: [],
};
const cards: T.ChapterCard[] = (
  [
    ["basics", "The basics", "quick", 7, 7],
    ["background", "Where you're from", "quick", 5, 5],
    ["study", "How you want to study", "quick", 6, 6],
    ["record", "Your school record", "quick", 4, 4],
    ["family", "Your family", "quick", 5, 5],
    ["visas", "Visas and travel", "quick", 6, 6],
    ["paying", "Paying for it", "quick", 4, 4],
    ["beyond", "Beyond the classroom", "story", 3, 3],
    ["story", "Your story", "story", 3, 5],
    ["about", "About you", "story", 4, 4],
    ["fine_print", "The fine print", "quick", 4, 5],
  ] as const
).map(([id, title, style, done, total]) => ({ id, title, blurb: "", style, done, total }));
const toldAt = (id: string, app: string, essay: string) => ({ id, applicationId: app, school: seven.find((x) => x.id === app)!, essay });
const detail = (key: string, label: string, value: string | null, kind: T.DetailKind = "text", hint: string | null = null, options: string[] = []) => ({ key, label, ask: label, kind, options, hint, value });
// the profile's questions as the server words them (lib/profile-questions)
type Asked = T.Profile["questions"][number];
const askedBy = (key: string, label: string, ask: string, kind: Asked["kind"], more: Partial<Asked> = {}): Asked => ({ key, label, ask, hint: null, kind, options: [], other: false, none: null, most: null, must: false, said: [], shown: null, open: false, ...more });
const picks = (xs: ([string, string] | string)[]) => xs.map((x) => (typeof x === "string" ? { value: x, label: x } : { value: x[0], label: x[1] }));
const askedLines = (places: string[] | null, most: string | null, fees: string | null) => [
  askedBy("preferences.locations", "Locations", "Which countries or cities would you like most?", "list", { hint: "Put a comma between them.", most: 12, none: "No preference", said: places ?? [], shown: places && places.join(" and "), open: !places }),
  askedBy("preferences.max_applications", "Applications", "How many applications do you want to send?", "number", { most: 50, said: most ? [most] : [], shown: most, open: !most }),
  askedBy("funding.application_fee_budget_usd", "Fee budget", "How much can you spend on application fees in total?", "money", { hint: "In US dollars. Put 0 if you only want schools with no fee, or a fee waiver.", most: 20_000, said: fees ? [fees] : [], shown: fees && `$${fees}`, open: !fees }),
];
const profile: T.Profile = {
  name: "Ada Okafor",
  firstName: "Ada",
  initials: "AO",
  email: "ada@example.com",
  joined: "2026-12-01",
  place: "Lagos, Nigeria",
  citizenship: "Nigeria",
  ready: 94,
  complete: 94,
  goals: { level: "masters", levelName: "Master's", fields: ["Product management", "Payments"], degrees: ["MBA", "MSc"], term: "Fall 2027", regions, places: [], avoid: ["Small towns"], need: "partial", budget: 20_000, tests: "will_take", next: "Product manager in payments", later: "Run a payments company across West Africa", why: "I sell what others choose to build. I'd like to choose.", most: null },
  work: [
    { company: "Marketlane", role: "Partnerships Lead", start: "2019", end: null, location: "Lagos", highlights: ["340 merchants on a backup line in nine months", "Leads a team of six"] },
    { company: "Marketlane", role: "Partnerships Associate", start: "2017", end: "2019", location: "Lagos", highlights: ["Bank partners across four states"] },
  ],
  education: [{ institution: "Eastgate University", degree: "BSc", field: "Economics", country: "Nigeria", start: "2012", end: "2016", grade: "4.21 out of 5", gpa: 4.21, gpa_scale: 5 }],
  tests: [{ name: "GMAT", status: "planned", score: null, date: "2027-01-16" }],
  english: "waiver",
  skills: ["Negotiation", "Pricing", "SQL", "French", "Leading a team"],
  stories: [
    { title: "The day the card machines went quiet", summary: "It was a Saturday in 2021. A trader in Yaba market called me because her card machine had gone quiet. It stayed quiet for six hours, on her best day of the week.\nI ran partnerships at the company behind that machine, so I went and sat with her. She'd written down every customer who walked away. There were 31.\nOn Monday I asked a second bank for a backup line. They said no twice. By the next rainy season 340 merchants had one.", metrics: ["six hours", "There were 31.", "340 merchants"], told: [toldAt("kb-why", "kingsbridge", "Why this programme"), toldAt("ha-1", "halden", "A problem you solved"), toldAt("as-1", "ashby", "Being written now")] },
    { title: "340 merchants in nine months", summary: "Door to door through one rainy season, with a team of six.", metrics: ["340 merchants", "team of six"], told: [toldAt("co-1", "corran", "Leading people"), toldAt("kb-goals", "kingsbridge", "Your goals")] },
    { title: "The product you couldn't stop", summary: "You argued against a launch, and you were right. You had no vote.", metrics: [], told: [toldAt("rv-1", "rivenhall", "A time you disagreed")] },
  ],
  details: {
    you: [
      detail("legal_first_name", "Legal first name", "Ada", "text", "Exactly as on your passport"),
      detail("legal_middle_name", "Middle name(s)", "Chiamaka", "text", "Leave empty if you have none"),
      detail("legal_last_name", "Legal last name (surname)", "Okafor"),
      detail("preferred_name", "Preferred first name", null),
      detail("date_of_birth", "Date of birth", "1994-03-14", "date"),
      detail("gender", "Gender", null, "select", null, ["Male", "Female", "Non-binary", "Another gender", "Prefer not to say"]),
      detail("city_of_birth", "City of birth", "Enugu"),
      detail("country_of_birth", "Country of birth", "Nigeria"),
      detail("passport_country", "Country that issued your passport", "Nigeria"),
      detail("passport_expiry", "Passport expiry date", "2031-06-18", "date", "Not the number: that stays with you"),
      detail("first_language", "First language", "Igbo"),
      detail("other_languages", "Other languages, with level", "English (fluent), French", "text", "e.g. French (fluent), Yoruba (native)"),
    ],
    reach: [
      detail("email", "Email for applications", "ada@example.com", "email"),
      detail("phone", "Phone (with country code)", "+234 800 000 0000", "tel"),
      detail("address_line1", "Address line 1", "12 Palm Close"),
      detail("address_line2", "Address line 2", "Yaba"),
      detail("city", "City", "Lagos"),
      detail("state", "State / province", null),
      detail("postal_code", "Postal code", null),
      detail("country", "Country", "Nigeria"),
    ],
  },
  referees: [
    { id: "femi", name: "Femi Adeyemi", email: "femi@marketlane.example", title: "Head of Partnerships", organization: "Marketlane", relationship: "Your line manager", phone: null, letter: { in: true, asked: "2026-12-08T09:00:00.000Z", schools: 5, talk: "t-femi", draft: null } },
    { id: "bello", name: "Dr Bello", email: "bello@eastgate.example", title: "Senior Lecturer", organization: "Eastgate University", relationship: "Taught you economics", phone: null, letter: { in: false, asked: "2026-12-18T09:20:00.000Z", schools: 4, talk: "t-bello", draft: "m-bello" } },
  ],
  chapters: cards,
  gaps: [{ key: "failure", ask: "A time something went wrong, and what you learned" }, { key: "three_words", ask: "How would your closest friend describe you, in three words?" }, { key: "unfinished", ask: "Have you ever left a degree unfinished?" }],
  questions: askedLines(["Toronto", "Amsterdam"], "8", "400"),
  conflicts: [{ id: "year", title: "Which year did you finish?", name: null, body: "Your CV says 2016 and your transcript says 2017.", options: ["2016", "2017"], from: ["Your CV", "Your transcript"], paper: { kind: "degree_certificate", label: "Scan your certificate" } }],
  regions,
  learned: [
    { id: "ls-1", about: "essays", text: "You cut long openings. Essays now start inside the story." },
    { id: "ls-2", about: "essays", text: "You say merchants, never customers." },
    { id: "ls-3", about: "shortlist", text: "You want a big city." },
    { id: "ls-4", about: "essays", text: "You write programme, not program." },
    { id: "ls-5", about: "essays", text: "You leave out the 2018 team move." },
  ],
};
// the same person on their first evening: signed up in a minute, with no CV yet
const profileFirst: T.Profile = {
  ...profile,
  ready: 22,
  complete: 38,
  goals: { ...profile.goals, fields: ["Product management"], degrees: [], avoid: [], need: null, budget: null, later: null, why: null, most: null },
  work: [],
  education: [],
  tests: [],
  skills: [],
  stories: [],
  referees: [],
  conflicts: [],
  learned: [],
  gaps: [{ key: "goals.degree_types", ask: "Which degrees would you consider?" }],
  questions: [
    askedBy("goals.degree_types", "Degree types", "Which degrees would you consider?", "choices", { hint: "Pick as many as you like.", options: picks(["MS / MSc", "MA", "MBA", "MiM", "MEng", "MPhil (research)", "MRes", "LLM", "MPP / MPA", "MFA", "MPH", "MEd"]), other: true, most: 12, open: true }),
    askedBy("funding.need", "Need", "How will you pay for it?", "choice", { hint: "Programmes where full funding is realistic move to the top if you need it.", options: picks([["full", "I need full funding"], ["partial", "Partial funding would work"], ["self", "I can pay"]]), open: true }),
    askedBy("education", "Education", "Where did you last study?", "school", { open: true }),
    askedBy("goals.why_masters", "Why this degree", "Why this degree, and why now?", "long", { hint: "A few sentences in your own words. Your essays build on this.", open: true }),
    askedBy("recommenders.count_lined_up", "Referees", "How many people can write you a reference?", "number", { hint: "Teachers, supervisors or managers. Their names go under Details and references.", most: 10, open: true }),
    ...askedLines(null, null, null),
  ],
};
const question = (key: string, label: string, text: string, kind: T.DetailKind, value: string | null, options: string[] = []): T.Chapter["questions"][number] => ({ key, label, ask: text, kind, options, hint: null, value, skipped: false });
// each chapter asks what the website's own chapter asks (lib/profile-chapters.ts), answered as Ada would
const yesNo = ["Yes", "No"];
const orNot = [...yesNo, "Prefer not to say"];
const real = (key: string, label: string, kind: T.DetailKind, value: string | null, options: string[] = [], hint: string | null = null) => ({ ...question(key, label, label, kind, value, options), hint });
const chapterAsks: Record<string, T.Chapter["questions"]> = {
  basics: [real("legal_first_name", "Legal first name", "text", "Ada", [], "Exactly as on your passport"), real("legal_middle_name", "Middle name(s)", "text", "Chiamaka", [], "Leave empty if you have none"), real("legal_last_name", "Legal last name (surname)", "text", "Okafor"), real("date_of_birth", "Date of birth", "date", "1994-03-14"), real("phone", "Phone (with country code)", "tel", "+234 800 000 0000"), real("gender", "Gender", "select", "Female", ["Male", "Female", "Non-binary", "Another gender", "Prefer not to say"]), real("title", "Title", "select", "Ms", ["Mr", "Ms", "Mrs", "Mx", "Dr", "None"])],
  background: [real("address_line1", "Address line 1", "text", "12 Palm Close"), real("city", "City", "text", "Lagos"), real("country", "Country", "text", "Nigeria"), real("country_of_birth", "Country of birth", "text", "Nigeria"), real("city_of_birth", "City of birth", "text", "Enugu")],
  study: [real("study_mode", "How you want to study", "select", "On campus", ["On campus", "Online", "Hybrid", "Any of these"]), real("attendance", "Full-time or part-time", "select", "Full-time", ["Full-time", "Part-time", "Either"]), real("entry_route", "Direct entry or a foundation year first?", "select", "Direct entry", ["Direct entry", "Foundation year", "Either"]), real("transfer_student", "Transferring from another university?", "yes_no", "No", yesNo), real("second_choice_field", "Second-choice subject, if your first is full", "text", "Technology management", [], "Many forms ask for one"), real("contacted_department", "Spoken to anyone at a department or a potential supervisor?", "long", "Maria Alvarez at Eastmere, at the open evening in November", [], "Who and when. Leave empty if not yet")],
  record: [real("strongest_subjects", "Your strongest subjects", "text", "Econometrics and microeconomics"), real("repeated_year", "Ever repeated a class or academic year?", "yes_no", "No", yesNo), real("education_gap", "Any break in your education (a year or more)?", "yes_no", "No", yesNo), real("years_in_english", "Years of study taught in English", "select", "All my education", ["None", "1 to 2", "3 to 4", "5 or more", "All my education"])],
  family: [real("parent1_relationship", "Parent or guardian 1", "select", "Mother", ["Mother", "Father", "Guardian", "Other"]), real("parent1_name", "Parent or guardian 1: full name", "text", "Ngozi Okafor"), real("parent1_occupation", "Their occupation", "text", "Head teacher"), real("siblings", "Number of siblings", "text", "2"), real("emergency_contact_name", "Emergency contact name", "text", "Ngozi Okafor")],
  visas: [real("current_visa", "Current visa or residence status", "text", "None", [], "e.g. none, F-1 student, UK Skilled Worker, permanent resident"), real("studied_in_country_before", "Studied in the country you're applying to before?", "yes_no", "No", yesNo), real("previous_visa_refusal", "Ever been refused a visa?", "yes_no", "No", orNot), real("visa_overstay", "Ever stayed in a country longer than your visa allowed?", "yes_no", "No", orNot), real("travelled_abroad", "Travelled outside your country before?", "yes_no", "Yes", yesNo), real("housing_plan", "Where you'd like to live", "select", "University housing", ["University housing", "Off campus", "With family", "Not sure yet"])],
  paying: [real("funding_source", "How you'll pay for your studies", "select", "A mix of these", ["Scholarship or funding", "Family", "Personal savings", "Employer sponsorship", "Loan", "A mix of these"]), real("funds_available", "Money you can show per year (tuition + living)", "select", "$15,000 to $30,000", ["Under $5,000", "$5,000 to $15,000", "$15,000 to $30,000", "$30,000 to $50,000", "Over $50,000", "I need full funding", "Prefer not to say"]), real("employer_sponsored", "Is an employer sponsoring you?", "yes_no", "No", yesNo), real("other_scholarships", "Other scholarships you've applied for or won", "long", "Aldermere Scholarship, 2027, waiting to hear", [], "Name, year, result")],
  beyond: [real("leadership", "Clubs, societies and leadership roles", "long", "President of the Eastgate Economics Society, 2015 to 2016"), real("volunteering", "Volunteering and community work", "long", "Mentor at Lagos Girls in Finance, two Saturdays a month since 2020", [], "Where, what you did, roughly how long"), real("skills", "Skills and certifications", "long", "Negotiation, pricing, SQL, French", [], "Software, tools, licences, courses")],
  story: [...[question("three_words", "Three words", "How would your closest friend describe you, in three words?", "text", null), question("failure", "Something that went wrong", "Tell me about a time something went wrong, and what you learned", "long", null), question("proud", "Proud of", "What are you proudest of?", "long", "Finding a backup line for 340 merchants.")], real("challenge_overcome", "A challenge you overcame", "long", "Building a backup payment line in nine months, when our bank partner walked away"), real("problem_to_solve", "A problem you want to help solve", "long", "Small traders in West Africa losing a day's sales whenever one payment line fails")],
  about: [real("marital_status", "Marital status", "select", "Prefer not to say", ["Single", "Married", "Divorced", "Widowed", "Separated", "Prefer not to say"]), real("first_generation", "First in your family to go to university?", "yes_no", "Yes", yesNo), real("military_service", "Military or national service", "select", "Completed national service (e.g. NYSC)", ["None", "Completed national service (e.g. NYSC)", "Veteran", "Currently serving", "Prefer not to say"]), real("accessibility_needs", "Would you like support or adjustments for a disability, condition or learning difference?", "yes_no", "No", orNot)],
  fine_print: [question("unfinished", "Unfinished degree", "Have you ever left a degree unfinished?", "yes_no", null), real("how_heard", "How you heard about the schools", "select", "Search engine", ["Search engine", "School website", "Social media", "Friend or family", "Alumni", "Education fair", "Rankings", "Employer"]), real("previously_applied", "Applied to any of these schools before?", "text", "No", [], "Which, and when"), real("disciplinary_history", "Ever had academic or disciplinary action at school or university?", "yes_no", "No", yesNo), real("criminal_history", "Ever been convicted of a criminal offence?", "yes_no", "No", yesNo)],
};
const chapters: T.Chapter[] = cards.map((c, i) => ({
  ...c,
  questions: chapterAsks[c.id],
  next: cards[i + 1] ? { id: cards[i + 1].id, title: cards[i + 1].title } : null,
}));
const move60 = (day: string, title: string, detail: string, amount: number, o: Partial<T.HistoryItem> = {}): T.HistoryItem => ({ at: at("11:00", `2026-12-${day}`), dir: amount > 0 ? "in" : "out", amount: Math.abs(amount), title, detail, status: amount > 0 ? "added" : "spent", expires: null, ...o });
const credits: T.Credits = {
  balance: 35,
  held: 50,
  schoolsHeld: 5,
  spent: 30,
  enoughFor: 3,
  expiring: null,
  pro: null,
  exempt: false,
  costs: { application: 10, check: 1, request: 1, invite: 10, group: 3 },
  packs: { pack: 60, pro: 160 },
  history: [
    move60("21", "Two programmes checked", "Harbourview and Norrvik", -2),
    move60("20", "A friend you invited finished setup", "You both got 10", 10),
    move60("18", "Fee waiver asked for", "Northfield, it saved you $75", -1),
    move60("14", "Two applications started", "Ashby and Rivenhall", -20, { status: "held" }),
    move60("12", "A friend you invited finished setup", "You both got 10", 10),
    move60("10", "Three applications started", "Kingsbridge, Halden and Corran", -30, { status: "held" }),
    move60("09", "Aid asked for", "Eastmere", -1),
    move60("06", "A friend you invited finished setup", "You both got 10", 10),
    move60("04", "60 credits bought", "On the website", 60),
    move60("03", "Two applications started", "Eastmere and Northfield", -20),
    move60("02", "Six programmes checked", "Your first matches", -6),
    move60("01", "Welcome to Ivyward", "", 25),
  ],
  invite: { url: "https://tryivyward.com/i/ada", joined: 3, finished: 3, groupSize: 5 },
  paused: false,
};
// how Ada has set her agents: schools are hers to add, and an email to a new school waits ten minutes before it goes
const dial: Record<string, T.GrantMode> = { research: "auto", draft: "auto", prefill: "auto", "school.add_drop": "approve", "email.follow_up": "auto_undo", "email.new_contact": "auto_undo", submit: "auto", "spend.app_fee": "approve" };
const settings: T.Settings = {
  email: "ada@example.com",
  timezone: "Africa/Lagos",
  agents: Object.entries(USER_SETTABLE).map(([id, modes]) => ({ id, ...PHONE_LABEL[id], mode: dial[id], undo: dial[id] === "auto_undo" ? 600 : null, choices: modes.map((m) => ({ id: m, label: PHONE_MODE[m] })) })),
  always: Object.entries(CAPABILITY_LABEL).filter(([id]) => !(id in USER_SETTABLE)).map(([id, l]) => ({ id, name: l.name, help: l.help })),
  feeLimit: 0,
  mail: { email: "ada@example.com", on: true },
  mailVia: "composio",
  calendar: { on: true },
  whatsapp: { state: "off", phone: null, link: null },
  digest: true,
  scamShield: true,
  push: { kinds: { yours: true, sent: true, replies: true, matches: true, deadlines: true, money: true, news: false }, quiet: [22, 7] },
  devices: 1,
  plan: { pro: false, until: null, cancelled: false },
};
const logins: T.Logins = {
  items: [
    { id: "lg-ht", applicationId: "halden", school: ht, host: "apply.halden.example", email: "ada@example.com", works: false, failed: true, at: at("18:30", "2026-12-20") },
    { id: "lg-ea", applicationId: "eastmere", school: ea, host: "apply.eastmere.example", email: "ada@example.com", works: true, failed: false, at: at("10:50", "2026-12-14") },
    { id: "lg-no", applicationId: "northfield", school: no, host: "apply.northfield.example", email: "ada@example.com", works: true, failed: false, at: at("15:10", "2026-12-21") },
  ],
  schools: [{ applicationId: "corran", school: co, url: "https://apply.corran.example" }],
};
const report: T.Report = {
  id: "w51",
  at: at("06:00", "2026-12-21"),
  weekOf: "2026-12-15",
  nextOn: "2026-12-28",
  headline: "Two applications sent, three replies, and Northfield waived its $75 fee.",
  working: "Your 340 merchants open every essay that schools answered.",
  change: "Your second reference. Four schools wait for it.",
  items: [
    { n: 1, title: "Your second reference", body: "Four schools wait for it. Remind Dr Bello", label: "Remind", action: "/messages?m=m-bello", done: false },
    { n: 2, title: "Your first interview", body: "Practise by 6 January", label: "Practise", action: "/practice?application=eastmere", done: false },
  ],
  stats: [{ value: "2", label: "applications sent" }, { value: "3", label: "replies from schools" }, { value: "$75", label: "in fees waived" }],
  closing: null,
};
const reports: T.Reports = {
  items: [
    { id: "w51", at: report.at, weekOf: "2026-12-15", headline: report.headline, stats: report.stats, open: 2 },
    { id: "w50", at: at("06:00", "2026-12-14"), weekOf: "2026-12-08", headline: "Two sets of essays written and checked. You signed Eastmere on Monday.", stats: [], open: 0 },
    { id: "w49", at: at("06:00", "2026-12-07"), weekOf: "2026-12-01", headline: "You joined. 14 programmes found, seven chosen, and your profile reached 80%.", stats: [], open: 0 },
  ],
};
const turn = (role: "them" | "you", text: string, o: Partial<T.Practice["sessions"][number]["turns"][number]> = {}) => ({ role, text, good: null, improve: null, risk: null, ...o });
const practice: T.Practice = {
  today,
  interview: { title: "Interview, 30 minutes", at: at("13:00", "2027-01-08") },
  host: { name: "Maria Alvarez", role: "MBA admissions" },
  asks: ["Why Eastmere, and why now?", "Tell me about a deal that went wrong.", "What would you change about your company?"],
  school: ea,
  programme: "MBA",
  questions: 7,
  sessions: [
    {
      id: "p1",
      kind: "school",
      at: at("18:40", "2026-12-21"),
      asked: 7,
      turns: [
        turn("them", "Why Eastmere, and why now?"),
        turn("you", "340 merchants, in nine months, with a team of six.", { good: "Numbers this exact are what they remember.", improve: "Say in one line why Eastmere is next." }),
        turn("them", "Walk me through your work at Marketlane."),
        turn("you", "I find the banks and shops that make small payments work.", { good: "Plain words, and true." }),
        turn("them", "Tell me about a deal that went wrong."),
        turn("you", "So eventually, after some back and forth, we...", { good: "It's a real story.", improve: "Open with what you lost. The reason can come second.", risk: "It takes a minute to reach the point." }),
        turn("them", "How do you lead people who don't report to you?"),
        turn("you", "I sit with them first. I went to Yaba market for a week.", { good: "A place and a week make it believable." }),
        turn("them", "What would you change about your company?"),
        turn("you", "I'd let shops see their own fees before they sign.", { good: "One clear idea, with a reason." }),
        turn("them", "What is your weakness?"),
        turn("you", "I don't really have a weakness in sales.", { improve: "Name one real gap, and what you did about it.", risk: "It sounds like you're avoiding the question." }),
        turn("them", "What would you like to ask us?"),
        turn("you", "Which payments firms hired from last year's class?", { good: "It shows you've read about the school." }),
      ],
    },
  ],
};

const allRegions: T.Region[] = [
  { id: "us", name: "the US" }, { id: "canada", name: "Canada" }, { id: "uk", name: "the UK" }, { id: "europe", name: "Europe" }, { id: "asia", name: "Asia" },
  { id: "australia_nz", name: "Australia and New Zealand" }, { id: "middle_east", name: "the Middle East" }, { id: "africa", name: "Africa" }, { id: "latin_america", name: "Latin America" },
];
const onboarding: T.Onboarding = {
  done: false,
  level: "masters",
  levels: [{ id: "undergraduate", name: "Bachelor's" }, { id: "masters", name: "Master's" }, { id: "phd", name: "PhD" }],
  fields: ["Product management", "Payments"],
  degrees: ["MBA"],
  term: "Fall 2027",
  terms: ["Fall 2027", "Spring 2028", "Fall 2028"],
  passport: "Nigeria",
  english: null,
  regions: ["canada", "uk", "us", "europe"],
  allRegions: allRegions,
  mostRegions: 9,
  documents: [],
  kinds,
  gmail: { available: true, email: null, via: "composio" },
  calendar: { available: true, on: false },
  whatsapp: { state: "off", phone: null },
  locked: false,
  matches: 0,
};
const first: T.FirstMatches = {
  items: [
    { id: "harbourview", school: hb, programme: "Management in Analytics", degree: "MMA", deadline: { date: "2027-02-15", days: days("2027-02-15") }, tuition: 31_000, points: [{ good: true, text: "Funding can cover all of it" }, { good: true, text: "A letter works in place of an English test" }, { good: false, text: "GMAT helps, but isn't required" }] },
    { id: "rivenhall", school: ri, programme: "MBA", degree: "MBA", deadline: { date: "2027-01-22", days: days("2027-01-22") }, tuition: 52_000, points: [{ good: true, text: "Full funding is possible" }, { good: true, text: "Two scholarships to go for" }] },
    { id: "norrvik", school: nk, programme: "International Business", degree: "MSc", deadline: { date: "2027-03-01", days: days("2027-03-01") }, tuition: 17_000, points: [{ good: true, text: "One scholarship to go for" }, { good: true, text: "No fee to apply" }] },
  ],
};
const widget: T.Widget = { today, state: "busy", lead: home.lead, next: home.next, agents: { count: 3, line: lines[0] }, deadlines: home.deadlines, counts: home.counts, move: null };
const config: T.Config = {
  oldest: "1.0", youngest: 16, appStore: null,
  auth: { url: "https://auth.example", key: "sample" },
  signIn: { apple: true, google: true, email: true },
  products: ["com.ivyward.app.credits.60", "com.ivyward.app.pro.monthly"],
  alerts: { android: null },
  pages: { privacy: "https://tryivyward.com/privacy", terms: "https://tryivyward.com/terms", help: "https://tryivyward.com/guides", ai: "https://tryivyward.com/guides/is-it-allowed-to-use-ai-for-university-applications" },
  write: "hello@example.com",
};
const session: T.Session = { user: { id: "00000000-0000-4000-8000-00000000ada0", email: "ada@example.com", name: "Ada Okafor", firstName: "Ada", initials: "AO" }, isNew: false, needsSetup: false, agreed: true };

// ---- spring: two schools said yes ----
type Moving = Extract<T.Move, { travel: unknown }>;
const spring = "2027-04-02";
const offer = (school: School, aid: number, tuition: number, living: number, total: number, years: number, acceptBy: string, starts: string): T.Move["offers"][number] => ({
  applicationId: school.id, school, programme: "MBA", status: "admitted", verified: true, aid, tuition, living, livingFrom: "school", year: tuition - aid + living, total, years, acceptBy, days: days(acceptBy, spring), starts, flags: [],
  work: "Up to 24 hours a week in term", after: school === kb ? "Up to three years after an MBA" : "One year after your degree, three for some fields", afterUrl: "https://example.org/work",
});
const offers: T.Move = { today: spring, paused: false, offers: [offer(kb, 12_000, 38_000, 21_000, 62_700, 1.33, "2027-04-15", "2027-09-07"), offer(no, 18_000, 30_000, 17_500, 59_000, 2, "2027-05-01", "2027-08-30")], cheapest: "northfield", line: "Two schools said yes", plan: null, drafts: drafts.filter((d) => ["m-aid", "m-decline"].includes(d.id)).map((d) => ({ id: d.id, subject: d.subject, purpose: d.purpose, opening: d.body.slice(0, 160) })) } as T.Move;
const homeOffers: T.Home = {
  ...home,
  today: spring,
  state: "offers",
  lead: ask({ key: "offer:kingsbridge", kind: "offer", title: "Kingsbridge said yes", body: "With $12,000 in aid for your first year.", action: "See your offers", href: "/move", minutes: 5, urgent: true, school: kb, applicationId: "kingsbridge", deadline: "2027-04-15", days: 13 }),
  next: [
    ask({ key: "draft:aid", kind: "draft", title: "Ask Kingsbridge to go higher", body: "Northfield's aid is a fair reason", action: "Read it", href: "/messages?m=m-aid", minutes: 3, school: kb }),
    ask({ key: "waitlist:ashby", kind: "draft", title: "Tell Ashby you'd still come", body: "You're on its waitlist", action: "Read it", href: "/applications/ashby", minutes: 3, school: as, applicationId: "ashby" }),
  ],
  deadlines: [],
};
// what the agents ask her that morning: what Eastmere's email says, whether they may fill in a form, and whether Halden
// has written. app-questions.test.ts checks that these are what the server makes of the same rows
export const questions: T.Decision[] = [
  {
    id: "q-eastmere",
    kind: "record_decision",
    title: "Eastmere said yes",
    body: "They'd love to have you this September, with $15,000 a year towards your fees.",
    todo: null,
    options: [],
    from: [],
    free: false,
    yes: "That's right",
    no: "Not right",
    said: "Noted. Your agents plan what's next",
    link: "/messages?t=eastmere",
    linkLabel: "Open the email",
    site: null,
    name: null,
    paper: null,
    due: "2027-05-01",
    outcome: "admitted",
    doubt: false,
    urgency: 9,
    school: ea,
    applicationId: "eastmere",
  },
  {
    id: "q-form",
    kind: "fill_form",
    title: "Register you for this event?",
    body: "It's online, on 14 April at 18:00, and you can ask about aid. Your agents fill it in with your name and contact details and, if it asks, your studies and documents.",
    todo: null,
    options: [],
    from: [],
    free: false,
    yes: "Yes, fill it in",
    no: "No",
    said: "Your agents are on it",
    link: "https://events.northfield.example/offer-holders",
    linkLabel: "Look at the form first",
    site: "events.northfield.example",
    name: "Offer-holder evening",
    paper: null,
    due: null,
    outcome: null,
    doubt: false,
    urgency: 7,
    school: no,
    applicationId: "northfield",
  },
  {
    id: "q-heard",
    kind: "decision_check",
    title: "Heard from Halden?",
    body: "They usually write by the end of March. Tell your agents what they said and they'll plan the next step.",
    todo: null,
    options: [{ value: "admitted", label: "Admitted" }, { value: "waitlisted", label: "Waitlisted" }, { value: "rejected", label: "Not admitted" }, { value: "not_yet", label: "Not yet" }],
    from: [],
    free: false,
    yes: "Approve",
    no: "Decline",
    said: "Approved",
    link: null,
    linkLabel: null,
    site: null,
    name: null,
    paper: null,
    due: null,
    outcome: null,
    doubt: false,
    urgency: 3,
    school: ht,
    applicationId: "halden",
  },
];
const [saidYes, mayWe, heard] = questions;
const asked = (d: T.Decision, body: string, action: string, urgent = false) => ask({ key: `decide:${d.id}`, kind: "decide", title: d.title, body, action, href: `/dashboard?decide=${d.id}`, minutes: 1, urgent, school: d.school, applicationId: d.applicationId });
const homeAsked: T.Home = {
  ...homeOffers,
  lead: asked(saidYes, "Open it, then your agents plan what's next", "Open it", true),
  next: [...[homeOffers.lead].filter((x) => x !== null), asked(mayWe, "Offer-holder evening", "Answer"), ...homeOffers.next, asked(heard, "Tell your agents what they said", "Answer")],
  decisions: questions,
  unread: { messages: 1, updates: 1 },
};
const talkAsked = talkOf(ea, {
  contact: "Maria Alvarez",
  application: { id: "eastmere", status: "under_review", programme: "MBA", deadline: null },
  messages: [letter({ id: "l-ea2", from: "Maria Alvarez", email: "admissions@eastmere.example", subject: "Your place on the Eastmere MBA", body: "Dear Ada,\n\nIt gives me great pleasure to offer you a place on the Eastmere MBA this September, with a scholarship of $15,000 a year towards your fees.\n\nPlease say yes or no in your account by 1 May. If you'd like to talk it through first, I'd be glad to.\n\nWarmest congratulations,\nMaria Alvarez\nMBA admissions", meaning: "They'd love to have you this September, with $15,000 a year towards your fees.", at: at("07:12", spring) })],
  asks: [asked(saidYes, "Open it, then your agents plan what's next", "Open it", true)],
});
const applicationsSpring: T.Applications = {
  today: spring,
  paused: false,
  blocked: 0,
  items: [
    pass(kb, "MBA", "admitted", "you", "Said yes, with $12,000", "2027-04-15", { tilt: "won", days: 13, action: { label: "See your offer", href: "/move" } }),
    pass(no, "MBA", "admitted", "you", "Said yes, with $18,000", "2027-05-01", { tilt: "won", days: 29 }),
    pass(as, "MBA", "waitlisted", "you", "Put you on its waitlist", null, { action: { label: "Read the letter", href: "/applications/ashby" } }),
    pass(co, "MSc Management", "under_review", "school", "Decides by 30 April", null, { sentAt: at("10:00", "2027-01-02") }),
    pass(ht, "MSc Technology Management", "under_review", "school", "Decides by 15 May", null, { sentAt: at("10:00", "2026-12-22") }),
    pass(ea, "MBA", "under_review", "school", "Decides by April", null, { sentAt: at("11:00", "2026-12-15") }),
    pass(ri, "MBA", "rejected", "done", "Said no", null, { tilt: "lost" }),
  ],
  counts: { all: 7, you: 3, agents: 0, school: 3, done: 1 },
};
const springApps = [
  { ...sent, today: spring, status: "admitted", who: "you" as const, headline: "Kingsbridge said yes", line: "With $12,000 in aid for your first year.", action: { label: "See your offer", href: "/move" }, admission: { confirmed: true, checking: false, mail: true } },
  { ...apps[3], today: spring, status: "waitlisted", who: "you" as const, headline: "You're on the waiting list", letter: { id: "m-stay", purpose: "loci" }, line: "They decide by 30 June.", lock: "sent" as const, form: null },
  { ...apps[4], today: spring, status: "rejected", who: "done" as const, headline: "Rivenhall said no", line: "It's one school's answer.", letter: { id: "m-why", purpose: "feedback_request" }, lock: "sent" as const, form: null },
] as T.Application[];

// ---- june: on the way to the first class ----
const june = "2027-06-01";
const mstep = (key: string, title: string, due: string | null, owner: T.Owner, state: T.TaskState, track: T.Track, o: Partial<T.MoveStep> = {}): T.MoveStep => ({ key, title, detail: null, due, owner, state, track, stage: track === "settle" ? "arrival" : track, step: key, tick: owner === "you", cta: null, href: null, url: null, ...o }) as T.MoveStep;
const road: T.MoveStep[] = [
  mstep("plan", "Write your study plan", "2027-06-03", "agents", "done", "visa"),
  mstep("permit", "Apply for your study permit", "2027-06-15", "you", "todo", "visa", { detail: "Answers ready, 20 minutes", cta: "Start", href: "/move#visa" }),
  mstep("biometrics", "Fingerprints and photo at VFS Lagos", "2027-06-25", "you", "todo", "visa"),
  mstep("housing", "Send the housing form", "2027-06-30", "you", "todo", "settle", { detail: "Rooms on campus go quickly", cta: "Open", url: "https://housing.kingsbridge.example" }),
  mstep("flight", "Book a flight you can change", "2027-07-10", "you", "todo", "travel", { cta: "See flights", href: "/move#travel" }),
  mstep("room", "Room on campus confirmed", "2027-07-16", "school", "waiting", "settle"),
  mstep("pack", "Your pack for the first week is ready", "2027-07-26", "agents", "waiting", "settle"),
  mstep("decision", "A decision on your permit", "2027-08-20", "embassy", "waiting", "visa"),
  mstep("fly", "Fly to Toronto", "2027-08-26", "you", "todo", "travel"),
  mstep("tuition", "First tuition payment, $13,000", "2027-08-31", "you", "todo", "funding"),
  mstep("orientation", "Orientation", "2027-09-01", "you", "todo", "settle"),
];
const trip = (id: string, kind: T.TripPick["kind"], title: string, detail: string, price: number, starts: string | null, ends: string | null, o: Partial<T.TripPick> = {}): T.TripPick => ({ id, kind, title, detail, price, currency: "USD", starts, ends, url: "https://example.org/book", chosen: false, source: "sample", via: [], takes: null, bags: null, change: null, cancel: null, ...o });
const cvs: T.Cvs = {
  items: [
    { id: "kingsbridge", school: kb, ready: true, opens: "Opens with the 340 merchants" },
    { id: "halden", school: ht, ready: true, opens: "Opens with pricing and SQL" },
    { id: "corran", school: co, ready: true, opens: "Opens with your team" },
    { id: "ashby", school: as, ready: false, opens: null },
    { id: "rivenhall", school: ri, ready: false, opens: null },
  ],
};
const event = (id: string, title: string, detail: string, starts: string | null, kind: T.CityEvent["kind"] = "event"): T.CityEvent => ({ id, kind, title, starts, venue: detail, url: "https://example.org", price: null });
const move = {
  today: june,
  paused: false,
  offers: offers.offers,
  cheapest: "northfield",
  line: "98 days to your first class",
  plan: {
    applicationId: "kingsbridge",
    school: kb,
    programme: "MBA",
    city: "Toronto",
    country: "Canada",
    accepted: true,
    guessed: null,
    acceptedAt: "2027-04-12",
    status: { tone: "ok", text: "On time. Your study permit is the next big thing." },
    countdown: { days: 98, label: "days to your first class" },
    starts: "2027-09-07",
    orientation: "2027-09-01",
    arriveBy: "2027-08-27",
    dates: [{ label: "Fly by", value: "26 August", date: "2027-08-26" }, { label: "Orientation", value: "1 Sept", date: "2027-09-01" }, { label: "First class", value: "7 Sept", date: "2027-09-07" }],
    tiles: [
      { track: "funding", label: "Money", status: "needs", main: "$27,000 to find", detail: "Three awards still open" },
      { track: "visa", label: "Visa", status: "needs", main: "Step 3 of 5", detail: "Apply by 15 June" },
      { track: "travel", label: "Flights", status: "ok", main: "From $768", detail: "The lowest in two weeks" },
      { track: "settle", label: "Toronto", status: "later", main: "First weeks", detail: "14 things on" },
    ],
    tracks: [{ id: "funding", label: "Money", done: 4, total: 8 }, { id: "visa", label: "Visa", done: 6, total: 9 }, { id: "travel", label: "Travel", done: 3, total: 6 }, { id: "settle", label: "Settle in", done: 5, total: 8 }],
    next: [road[1], road[3]],
    working: ["Watching fares to Toronto", "Checking three awards that are still open"],
    tasks: road,
    feed: [],
  },
  money: {
    year: { tuition: 38_000, living: 21_000, total: 59_000, aid: 12_000, budget: 20_000, pledges: 0, gap: 27_000 },
    rows: [
      { key: "permit", date: "2027-06-15", what: "Study permit fees", note: "On the government's site", amount: "CAD 235", done: false },
      { key: "flight", date: "2027-07-10", what: "Your flight", note: "A fare you can change", amount: "about $768", done: false },
      { key: "tuition", date: "2027-08-31", what: "First tuition payment", note: "On Kingsbridge's page", amount: "$13,000", done: false },
    ],
    proof: null,
    gap: 27_000,
    budget: 20_000,
    pledged: 0,
    deposit: 1_000,
    depositDue: "2027-04-15",
    awards: [{ id: "lindqvist", name: "Lindqvist Award", amount: "$6,000", deadline: "2027-06-20", url: null }, { id: "baobab", name: "Baobab Scholars", amount: "$5,000", deadline: "2027-07-01", url: null }, { id: "meridian", name: "Meridian Travel Grant", amount: "$4,000", deadline: "2027-07-15", url: null }],
    sponsors: [
      { id: "sp1", name: "Femi Adeyemi", email: "femi@marketlane.example", relationship: "manager", organization: "Marketlane", role: "Your line manager", status: "drafted", messageId: "m-femi", reply: null, pledge: null, at: null },
      { id: "sp2", name: "Ngozi Eze", email: "ngozi@example.com", relationship: "former_boss", organization: null, role: "Your first boss", status: "pledged", messageId: null, reply: "Will help", pledge: null, at: null },
      { id: "sp3", name: "Tunde Bakare", email: "tunde@example.com", relationship: "mentor", organization: null, role: "Your mentor", status: "sent", messageId: null, reply: null, pledge: null, at: at("09:00", "2027-05-28") },
    ],
    sponsorsMost: 8,
    ideas: [],
    hasWork: true,
  },
  visa: {
    name: "Canadian study permit",
    word: "permit",
    document: "Letter of acceptance",
    granted: false,
    applyBy: "2027-06-15",
    expected: "2027-08-20",
    decisionBy: "2027-08-26",
    waitWeeks: 1,
    processingWeeks: 8,
    checked: true,
    risk: "ok",
    overdue: false,
    note: null,
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html",
    bookUrl: "https://visa.vfsglobal.com",
    steps: [
      mstep("loa", "Letter of acceptance", null, "school", "done", "visa", { detail: "In, from Kingsbridge" }),
      mstep("pal", "Attestation letter", null, "school", "done", "visa", { detail: "In, from Ontario" }),
      mstep("send", "Send the application", "2027-06-15", "you", "todo", "visa", { detail: "All 52 answers are ready to copy across", cta: "Start" }),
      mstep("bio", "Fingerprints and photo", "2027-06-25", "you", "todo", "visa", { detail: "VFS Global, Lagos, about 25 June" }),
      mstep("decide", "Decision", "2027-08-20", "embassy", "waiting", "visa", { detail: "About 20 August, 8 weeks on average" }),
    ],
    facts: { where: "Lagos", wait: "About a week", processing: "8 weeks on average", fees: [{ what: "Study permit", amount: "CAD 150", url: "https://www.canada.ca" }, { what: "Fingerprints and photo", amount: "CAD 85", url: "https://www.canada.ca" }], documents: ["Passport", "Letter of acceptance", "Attestation letter", "Proof of money", "Two photos", "Study plan"], notes: [], checkedAt: "2027-06-01" },
    answers: "# 1. Your application\n- **Where are you applying from:** Nigeria\n- **What are you applying for:** A study permit\n- **Have you applied to come to Canada before:** No\n# 2. Personal details\n- **Family name:** Okafor\n- **Given names:** Ada Chiamaka\n- **Date of birth:** 14 March 1994\n- **Place of birth:** Enugu, Nigeria\n- **Citizenship:** Nigeria\n- **Where you live now:** Nigeria, as a citizen\n- **Marital status:** Never married\n- **Passport number:** (copy from your passport)\n# 3. Your studies in Canada\n- **School:** Kingsbridge University\n- **Programme:** MBA\n- **Start date:** 7 September 2027\n- **Student number:** (add this)\n# 4. Money\n- **Money you have for your first year:** CAD 27,500\n- **Who else is paying:** Kingsbridge University, a scholarship of USD 12,000\n# 5. Education\n- **Highest degree:** BSc Economics, Eastgate University, 2017\n- **Taught in:** English\n# 6. Work\n- **Job now:** Partnerships Lead, Marketlane, Lagos\n- **Since:** January 2021\n",
    statement: null,
    letter: null,
    refusal: null,
    practised: false,
    passportExpiry: "2031-06-01",
  },
  travel: {
    from: "LOS",
    to: "YYZ",
    mode: "links",
    flights: [trip("et", "flight", "Ethiopian", "1 stop, 23 h 5 min, 2 bags", 768, "2027-08-26T13:40:00+01:00", "2027-08-27T07:45:00-04:00", { source: "monid:jinko", via: [{ city: "Addis Ababa", code: "ADD", lands: "2027-08-26T20:45:00+03:00", leaves: "2027-08-26T23:10:00+03:00" }], takes: "23 h 5 min", bags: "2 of 23 kg", change: 75, cancel: 200 }), trip("ac", "flight", "Air Canada", "1 stop, 20 h 40 min, 2 bags", 812, "2027-08-26T22:10:00+01:00", "2027-08-27T13:50:00-04:00", { via: [{ city: "Frankfurt", code: "FRA", lands: "2027-08-27T05:55:00+02:00", leaves: "2027-08-27T10:40:00+02:00" }], takes: "20 h 40 min", bags: "2 of 23 kg", change: 0, cancel: null }),
      trip("qr", "flight", "Qatar Airways", "1 stop, 24 h 10 min, 2 bags", 829, "2027-08-26T15:20:00+01:00", "2027-08-27T10:30:00-04:00"), trip("lh", "flight", "Lufthansa", "1 stop, 21 h 30 min, 1 bag", 846, "2027-08-26T23:05:00+01:00", "2027-08-27T15:35:00-04:00"),
      trip("tk", "flight", "Turkish Airlines", "1 stop, 25 h, 2 bags", 851, "2027-08-27T21:30:00+01:00", "2027-08-28T17:30:00-04:00"), trip("ba", "flight", "British Airways", "1 stop, 22 h 15 min, 1 bag", 902, "2027-08-26T22:45:00+01:00", "2027-08-27T16:00:00-04:00")],
    stays: [trip("st1", "stay", "Annex Guest House", "10 minutes from campus", 54, "2027-08-27", "2027-09-01"), trip("st2", "stay", "College Street Rooms", "5 minutes from campus", 61, "2027-08-27", "2027-09-01")],
    cars: [],
    booking: null,
    prices: ["05-19:842", "05-20:842", "05-21:861", "05-22:874", "05-23:874", "05-24:872", "05-25:858", "05-26:858", "05-27:851", "05-28:836", "05-29:829", "05-30:805", "05-31:786", "06-01:768"].map((x) => ({ day: `2027-${x.split(":")[0]}`, low: Number(x.split(":")[1]), currency: "USD" })),
    steps: [road[4], road[8]],
    traveller: { name: "Ada Chiamaka Okafor", dob: "1994-03-14", email: "ada@example.com", phone: "+234 800 000 0000", nationality: "Nigeria", gender: null },
    pickup: { note: "Sign up by 14 August", url: "https://kingsbridge.example/arrive" },
    housingUrl: "https://housing.kingsbridge.example",
    housingBy: "2027-06-30",
    from14: "2027-08-12",
  },
  city: {
    name: "Toronto",
    events: [event("e1", "Payments meetup", "Free, in your field", at("22:00", "2027-09-08")), event("e2", "Nigerian students' dinner", "On campus, $5", at("22:30", "2027-09-10"), "community"), event("e3", "Business careers fair", "Bring your CV, 40 employers", at("14:00", "2027-09-14"), "career"),
      event("e4", "Welcome week fair", "Kingsbridge main hall, free", at("15:00", "2027-09-15")), event("e5", "Product people of Toronto", "Free, talks and pizza", at("22:00", "2027-09-16"), "community"),
      event("e6", "Afrobeats night", "On the waterfront, $10", at("23:30", "2027-09-17")), event("e7", "Writing a Canadian CV", "Careers office, free", at("17:00", "2027-09-20"), "career"),
      event("e8", "Fintech founders' breakfast", "Free, book a place", at("12:30", "2027-09-22"), "career"), event("e9", "Second-hand furniture day", "Student union, bring a friend", at("14:00", "2027-09-25")),
      event("e10", "West African cooking class", "On campus, $12", at("21:00", "2027-09-28"), "community"), event("e11", "Open data evening", "Free, bring a laptop", at("22:00", "2027-09-30"), "career"),
      event("e12", "Autumn film festival", "Student tickets, $8", at("23:00", "2027-10-02")), event("e13", "Campus five-a-side", "Every Sunday, free", at("15:00", "2027-10-03"), "community"),
      event("e14", "Bank recruiting evening", "MBA students only", at("21:30", "2027-10-06"), "career")],
    places: [event("c1", "Open a bank account", "Day 1", null, "place"), event("c2", "Get a local SIM", "Day 1, from $25", null, "place"), event("c3", "Student travel card", "Day 2", null, "place")],
    guide: null,
    career: null,
    pack: null,
    steps: [],
    work: "Up to 24 hours a week in term",
    workUrl: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/work-off-campus.html",
    after: "Up to three years after an MBA",
    health: "Kingsbridge's own plan covers you from your first day",
  },
  drafts: [{ id: "m-femi", subject: "Kingsbridge, and a question", purpose: "sponsor_request", opening: "Kingsbridge has offered me a place on its MBA, and I'd like to come back to payments afterwards. Could our learning budget cover part of the first year?" }, { id: "m-time", subject: "Paying my first tuition in two parts", purpose: "payment_plan", opening: "I've accepted my place on your MBA" }, { id: "m-january", subject: "Starting in January instead", purpose: "deferral_request", opening: "I've accepted my place on your MBA" }],
  scamShield: { on: true, mail: true },
  family: { url: "https://tryivyward.com/p/ada" },
} satisfies Moving;
const homeMove: T.Home = {
  ...home,
  today: june,
  state: "move",
  lead: ask({ key: "move:permit", kind: "move", title: "Apply for your study permit", body: "Answers ready, 20 minutes", action: "Start", href: "/move#visa", minutes: 20, urgent: true, school: kb, applicationId: "kingsbridge", deadline: "2027-06-15", days: 14 }),
  next: [ask({ key: "move:housing", kind: "move", title: "Send the housing form", body: "Rooms on campus go quickly", action: "Open", href: "/move#settle", minutes: 10, school: kb })],
  journey: { stage: "visa", label: "Visa", title: "Your study permit", done: 5, total: 10 },
  move: { accepted: true, school: "Kingsbridge", city: "Toronto", country: "Canada", days: 98, label: "days to your first class", line: "On time. Your study permit is the next big thing." },
  deadlines: [],
  unread: { messages: 1, updates: 0 },
};

export const samples: Record<string, object> = {
  home, "home@quiet": homeQuiet, "home@first": homeFirst, "home@paused": homePaused, "home@spring": homeOffers, "home@asked": homeAsked, "home@june": homeMove,
  agents, "agents@paused": { ...agents, paused: true, pausedAt: at("20:40", "2026-12-21"), now: [] } satisfies T.Agents, journey, updates, applications, "applications@spring": applicationsSpring, "applications@first": { ...applications, items: [], counts: { all: 0, you: 0, agents: 0, school: 0, done: 0 } } satisfies T.Applications,
  ...Object.fromEntries(apps.map((a) => [`applications/${a.id}`, a])), "applications/kingsbridge@sending": sending, "applications/kingsbridge@sent": sent,
  ...Object.fromEntries(springApps.map((a) => [`applications/${a.id}@spring`, a])),
  "applications/kingsbridge/packet": packet, "applications/corran/packet": packetShort, "applications/ashby/packet": packetClosed, "applications/halden/packet": packetUnread, "applications/kingsbridge/plan": plan, "applications/northfield/record": receipt,
  "essays/kb-why": essay, "essays/kb-short": essayShort, "essays/kb-goals": essayGoals,
  shortlist, "shortlist@first": { ...shortlist, programmes: [], awards: [], finding: homeFirst.finding } satisfies T.Shortlist, "programmes/harbourview": programme, "scholarships/aldermere": scholarship,
  cvs, "cvs@first": { ...cvs, items: [] } satisfies T.Cvs, messages, ...Object.fromEntries(talks.map((t) => [`messages/${t.id}`, t])), "messages/eastmere@asked": talkAsked, ...Object.fromEntries(drafts.map((d) => [`drafts/${d.id}`, d])),
  documents, "documents/transcript": transcript, "documents/cv": cv, profile, "profile@first": profileFirst, ...Object.fromEntries(chapters.map((c) => [`profile/chapters/${c.id}`, c])),
  credits, settings, logins, reports, "reports/w51": report, practice, move: offers, "move@june": move, onboarding, "onboarding/first": first, widget, config, session,
};

const out = process.argv[2];
if (out && process.argv[1]?.endsWith("app-samples.ts")) {
  mkdirSync(out, { recursive: true });
  for (const [name, body] of Object.entries(samples)) writeFileSync(`${out}/${name.replaceAll("/", ".")}.json`, JSON.stringify(body));
  console.log(`${Object.keys(samples).length} answers`);
}
