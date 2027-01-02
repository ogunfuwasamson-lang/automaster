// design preview: a fake supabase client that answers from fixtures, so signed-in screens can be
// rendered and screenshotted locally without an account or a database. development only:
// it is never active in a production build.
import type { User } from "@supabase/supabase-js";

export const previewMode = () => process.env.NODE_ENV !== "production" && process.env.AM_PREVIEW === "1";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();

const PROFILE = {
  identity: { full_name: "Ada Okafor", citizenship: "Nigeria", country_of_residence: "Nigeria", city: "Lagos" },
  education: [{ institution: "University of Lagos", degree: "B.Sc", field: "Economics", country: "Nigeria", start: "2012", end: "2016", grade: "Second Class Upper", gpa: null, gpa_scale: null }],
  work: [
    { company: "Paystack", role: "Partnerships Lead", start: "2021", end: null, location: "Lagos", highlights: ["Grew merchant base from 2,000 to 11,000", "Closed 14 bank partnerships"] },
    { company: "Kuda", role: "Business Development Manager", start: "2018", end: "2021", location: "Lagos", highlights: ["Launched SME onboarding, 40% faster activation"] },
  ],
  tests: [{ name: "GMAT", status: "planned", score: null, date: null }],
  english: { route: "waiver", notes: "Degree taught in English" },
  goals: {
    study_level: "masters",
    fields: ["Business", "Finance"],
    research_interests: null,
    degree_types: ["MBA", "MS / MSc"],
    target_term: "Fall 2027",
    short_term_goal: "Product strategy at a global fintech",
    long_term_goal: "Build payments infrastructure for African SMEs",
    why_masters: "To move from partnerships into product leadership",
    gmat_gre_plan: "avoid",
  },
  funding: { need: "partial", annual_budget_usd: 20000, application_fee_budget_usd: 600, notes: null },
  preferences: { regions: ["us", "uk", "canada"], locations: [], avoid: null, stem_preferred: true, max_applications: 12 },
  recommenders: { count_lined_up: 2, notes: null },
  stories: [{ title: "Scaled merchant onboarding", summary: "Rebuilt the onboarding flow with ops and product and cut activation time.", metrics: ["5.5x merchants", "40% faster"] }],
  skills: ["Partnerships", "SQL", "Negotiation"],
  notes: [],
  confirmed_facts: [],
  skipped_gaps: [],
};

const school = (name: string, country: string) => ({ name, country, city: null, state: null, region: country === "United Kingdom" ? "uk" : country === "Canada" ? "canada" : "us", ranking_note: null });
const art = (kind: string, title: string, approved: boolean, version = 2) => ({
  id: `${title}-${kind}`,
  kind,
  title,
  prompt: kind === "strategy" ? null : "Why this program, and why now? (500 words)",
  word_limit: kind === "strategy" ? null : 500,
  current_version: version,
  artifact_versions: [
    {
      id: `${title}-v${version}`,
      version,
      content:
        kind === "strategy"
          ? "Lead with the merchant growth story. Tie it to the program's fintech lab and the entrepreneurship track."
          : "When I joined Paystack, 2,000 merchants used us. Three years later it was 11,000, and most of that growth came from one change: we stopped asking small businesses to fill in forms they did not understand...\n\nThat is why I want to study here.",
      author: "agent",
      critique: { status: "ready", unsupported_claims: [], issues: [{ severity: "low", issue: "the ending is abrupt", fix: "close on what you will build after the program" }], summary: "Specific and well supported." },
      user_approved_at: approved ? ago(600) : null,
      created_at: ago(900),
    },
  ],
});
const app = (id: string, s: { name: string; country: string }, prog: string, status: string, due: number | null, runner = "idle", note: string | null = null, arts = [art("essay", "Why this program", status === "packet_approved"), art("short_answer", "Career goals", true)]) => ({
  id,
  status,
  tier: "target",
  fit_score: 8,
  fit_reasoning: "Strong match for fintech product goals.\n⚑ GMAT waiver is case by case",
  angle: "Operator who scaled merchant payments",
  target_deadline: due === null ? null : day(due),
  portal_url: null,
  attested_at: status === "packet_approved" ? ago(1000) : null,
  packet_approved_at: status === "packet_approved" ? ago(1000) : null,
  runner_status: runner,
  runner_note: note,
  runner_updated_at: ago(30),
  runner_live_url: null,
  runner_state: {},
  runner_mode: "cloud",
  programs: {
    id: `p-${id}`,
    name: prog,
    degree: prog.split(" ")[0],
    url: "https://example.edu/program",
    stem_designated: true,
    test_policy: "waivable",
    app_fee_usd: 90,
    fee_waiver: "Available on request for candidates from emerging markets",
    tuition_usd: 54000,
    deadlines: due === null ? [] : [{ round: "Round 1", date: day(due), funding_priority: "yes" }],
    funding_signals: { full_funding_realistic: "possible", summary: "Merit scholarships up to 50% for Round 1 applicants.", english_moi_waiver: "accepted", post_study_work: null },
    source_urls: ["https://example.edu/a", "https://example.edu/b"],
    schools: school(s.name, s.country),
    funding_opportunities: [{ name: "Dean's Fellowship", kind: "merit_scholarship", amount_note: "Up to $25,000", intl_eligible: true, url: null }],
  },
  artifacts: [art("strategy", "Positioning", false, 1), ...arts],
});

// the fake client doesn't read json paths: `reason` mirrors runner_state.reason, as `reason:runner_state->>reason` would
const withState = <T extends object>(a: T, st: Record<string, unknown>) => ({ ...a, runner_state: st, reason: (st.reason as string | undefined) ?? null, resting: (st.resting as string | undefined) ?? null });
// which stage of the signed-in pages to show (AM_PREVIEW_STAGE). nothing set: applications under way.
//   start, cv: a list and nothing started; cv: no papers and few credits either.  finding, none: no list yet, or none found
//   quiet: nothing waits for them.  paused: they paused everything.  down: the agents rest on our side
//   essays: questions before one essay, a line in another that isn't in the profile, one for last year's question
//   offers, move: after an admission (0041), two offers to choose between, or one accepted and the move under way
const STAGES = ["start", "cv", "finding", "none", "quiet", "paused", "down", "essays", "offers", "move"] as const;
type Stage = (typeof STAGES)[number];
const STAGE: Stage | null = STAGES.find((x) => x === process.env.AM_PREVIEW_STAGE) ?? null;
const NEW = STAGE === "start" || STAGE === "cv" || STAGE === "finding" || STAGE === "none"; // nothing started

// an essay with one thing in its last check changed
const piece = (title: string, version: number, o: { prompt?: string; limit?: number | null; text?: string; critique?: Record<string, unknown>; approved?: boolean } = {}) => {
  const a = art("essay", title, !!o.approved, version);
  const [v] = a.artifact_versions;
  return { ...a, prompt: o.prompt ?? a.prompt, word_limit: o.limit === undefined ? a.word_limit : o.limit, artifact_versions: version ? [{ ...v, content: o.text ?? v.content, critique: { ...v.critique, ...o.critique } }] : [] };
};
const ESSAYS = [
  piece("Why Questrom", 0, { prompt: "What do you want to do after your MBA, and why is Questrom the right place to prepare for it? (500 words)" }),
  piece("Leadership", 2, {
    prompt: "Tell us about a time you led people through a change. (400 words)",
    limit: 400,
    text: "In 2023 our biggest merchants stopped answering our calls. I took three colleagues to Alaba market and we sat in their shops for a week.\n\nI trained 40 agents in one weekend. We rewrote the sign-up form on a shop counter, with the owners correcting us, and by the end of the month they were signing each other up.",
    critique: { status: "blocked", unsupported_claims: ["“I trained 40 agents in one weekend.” We have 12 agents in your profile."], lines: ["I trained 40 agents in one weekend."], issues: [] },
  }),
  piece("Career goals", 3, {
    prompt: "Last year's question. This year's isn't out yet. What are your short-term and long-term career goals? (300 words)",
    limit: 300,
    critique: { strong: false, cut: ["We won the national fintech award in 2022."], issues: [{ severity: "low", issue: "the ending is abrupt", fix: "close on what you will build after the programme" }] },
  }),
  piece("Optional essay", 2, { prompt: "Is there anything else we should know? (200 words)", limit: 200, critique: { strong: true, issues: [] }, approved: true }),
];

const UNDER_WAY = [
  withState(app("a1", { name: "University of Edinburgh", country: "United Kingdom" }, "MSc Finance and Technology", "packet_approved", 7, "needs_you", "add your country of birth in Profile, under Details for application forms, then choose Try again"), { reason: "missing", portal: { ok: true }, signedIn: true, formPages: ["a"] }),
  app("a2", { name: "Rice University, Jones School", country: "United States" }, "MBA, Full-time", "ready_for_review", 9),
  withState(app("a3", { name: "University of Toronto, Rotman", country: "Canada" }, "Master of Financial Risk Management", "packet_approved", 12, "needs_you", "this portal blocks cloud browsers. Open the live browser to get past the check yourself, or let it run in your Chrome"), { reason: "blocked", portal: { ok: true } }),
  // its form is found while the essays are written: they make their account there
  withState(app("a4", { name: "Boston University Questrom", country: "United States" }, "Full-time MBA", "preparing", 20, "idle", null, STAGE === "essays" ? ESSAYS : [art("essay", "Why Questrom", false), art("short_answer", "Leadership", true)]), { portal: { ok: true, join: true, url: "https://apply.questrom.example/apply/", platform: "slate" } }),
  withState(app("a5", { name: "Imperial College Business School", country: "United Kingdom" }, "MSc Innovation, Entrepreneurship and Management", "packet_approved", 31, "running"), { portal: { ok: true }, signedIn: true, formPages: ["a", "b", "c"], stepOf: { at: 4, of: 7 }, uploads: ["cv"] }),
  // stopped on our side: the applicant sees "Ivyward is working on…", the operator gets the note
  withState(app("a9", { name: "HEC Montréal", country: "Canada" }, "MSc Global Supply Chain Management", "packet_approved", 25, "needs_you", "can't find the next step on this page; open the portal and move to the next section"), { reason: "stuck", portal: { ok: true }, signedIn: true, formPages: ["a", "b"] }),
  // the applicant creates the account: the card with the link, email and password
  withState(app("a10", { name: "Missouri State University", country: "United States" }, "MBA, STEM track", "packet_approved", 160, "needs_you", "this portal only lets a person create the account. Create it with the email and password shown, then the agents carry on"), { reason: "account", portal: { ok: true, url: "https://gradcas2027.cas.myliaison.com/" } }),
  app("a6", { name: "Georgetown McDonough", country: "United States" }, "MS Business Analytics", "submitted", 40, "submitted", "portal showed a confirmation"),
  app("a7", { name: "McGill Desautels", country: "Canada" }, "Master of Management in Analytics", "shortlisted", 55),
  app("a8", { name: "Duke Fuqua", country: "United States" }, "MMS: Foundations of Business", "researching", 70),
];

// facts: what the school's pages say, so the list has something likely, possible and ambitious in it (lib/chance)
type Facts = { funding_signals?: Record<string, unknown> } & Record<string, unknown>;
const listed = (id: string, s: { name: string; country: string }, prog: string, due: number, fit: number | null, facts: Facts = {}) => {
  const a = app(id, s, prog, "shortlisted", due);
  return { ...a, fit_score: fit, programs: { ...a.programs, ...facts, funding_signals: { ...a.programs.funding_signals, ...facts.funding_signals } } };
};
const LISTED = [
  listed("s1", { name: "University of Toronto", country: "Canada" }, "MBA", 26, 9, { test_policy: "required", ielts_min: 7, tuition_usd: 62000, funding_signals: { tuition_basis: "a_year", grade: { four: 3 } } }),
  listed("s2", { name: "University of Edinburgh", country: "United Kingdom" }, "MSc Management", 40, 8, { test_policy: "not_required", ielts_min: 7, tuition_usd: 38000, duration_months: 12, funding_signals: { grade: { cls: "upper" }, english_moi_waiver: "not_accepted" } }),
  listed("s3", { name: "Rice University", country: "United States" }, "MBA, Full-time", 52, 8),
  listed("s4", { name: "McGill University", country: "Canada" }, "Master of Management in Analytics", 66, 7, { tuition_usd: 24000, funding_signals: { tuition_basis: "a_year", grade: { four: 3.2 } } }),
  listed("s5", { name: "Lund University", country: "Sweden" }, "MSc Finance", 74, null, { test_policy: "optional", tuition_usd: 16000, funding_signals: { tuition_basis: "a_year", grade: { cls: "upper" } } }),
  listed("s6", { name: "University of Glasgow", country: "United Kingdom" }, "MSc International Business and Entrepreneurship", 88, null, { test_policy: "not_required", ielts_min: 6.5, tuition_usd: 19000, duration_months: 12, funding_signals: { grade: { cls: "lower" } } }),
  listed("s7", { name: "KU Leuven", country: "Belgium" }, "Master of Business Administration", 12, null, { test_policy: "unknown", tuition_usd: null, funding_signals: { english_moi_waiver: "unknown", full_funding_realistic: "unknown" } }),
  listed("s8", { name: "University of Mannheim", country: "Germany" }, "Master in Management", 130, null, { test_policy: "not_required", tuition_usd: null, funding_signals: { summary: "No tuition fees (a semester contribution for services still applies)", grade: { cls: "upper" } } }),
  listed("s9", { name: "Aston University", country: "United Kingdom" }, "MSc Business Analytics", 95, null, { test_policy: "not_required", ielts_min: 6.5, tuition_usd: 18000, duration_months: 12, funding_signals: { grade: { cls: "lower" } } }),
];
const APPS = STAGE === "finding" || STAGE === "none" ? [] : NEW ? LISTED : STAGE === "quiet" ? UNDER_WAY.filter((a) => ["a5", "a6", "a7"].includes(a.id)) : UNDER_WAY;

const ADMITTED = STAGE === "move" || STAGE === "offers";
// where they're going: Toronto, or with AM_PREVIEW_MOVE another of the places the move is rehearsed for (tests/move-rehearsal),
// as it looks before the visa agent has read anything
const PLACES = {
  canada: { name: "University of Toronto", country: "Canada", city: "Toronto", airport: "YYZ" },
  uk: { name: "University of Leeds", country: "United Kingdom", city: "Leeds", airport: "MAN" },
  us: { name: "Boston University", country: "United States", city: "Boston", airport: "BOS" },
  germany: { name: "Technical University of Munich", country: "Germany", city: "Munich", airport: "MUC" },
  australia: { name: "University of Melbourne", country: "Australia", city: "Melbourne", airport: "MEL" },
};
// (AM_PREVIEW_MOVE=uk-new: the day they say yes, when nobody knows the first day of class)
const [WHERE, NEWLY] = (process.env.AM_PREVIEW_MOVE ?? "").split("-");
const TO = PLACES[WHERE as keyof typeof PLACES] ?? PLACES.canada, READ = TO === PLACES.canada && !NEWLY;
const admit = (id: string, s: { name: string; country: string; city: string }, prog: string, status: string, aid: number, acceptBy: number, facts: Record<string, unknown>) => ({
  ...app(id, { name: s.name, country: s.country }, prog, status, null, "submitted", null, []),
  aid_offered: { amount_usd: aid, note: aid ? "Merit scholarship" : "", accept_by: day(acceptBy) },
  offer_facts: facts,
  accepted_at: status === "accepted" ? ago(60 * 24 * 3) : null,
  decision_at: ago(60 * 24 * 6),
  programs: { ...app(id, s, prog, status, null).programs, duration_months: 16, tuition_usd: 38000, schools: { ...school(s.name, s.country), city: s.city } },
});
const ADMITS = ADMITTED
  ? [
      admit("m1", { name: TO.name, country: TO.country, city: TO.city }, "Master of Financial Risk Management", STAGE === "move" ? "accepted" : "admitted", 12000, 9, { ...(NEWLY ? {} : { start_date: day(READ ? 112 : 190), orientation_date: day(READ ? 106 : 184) }), ...(READ ? { tuition_usd_year: 38000, living_usd_year: 21000, pickup: "offered", pickup_note: "Sign up on the international student centre's page by two weeks before you land.", housing_deadline: day(30), checked_at: ago(600) } : {}) }),
      admit("m2", { name: "University of Edinburgh", country: "United Kingdom", city: "Edinburgh" }, "MSc Finance and Technology", "admitted", 0, 12, { start_date: day(100), tuition_usd_year: 44000, living_usd_year: 17000, checked_at: ago(900) }),
    ]
  : [];
const MOVE_TABLES: Record<string, Record<string, unknown>[]> =
  STAGE === "move"
    ? {
        move_plans: [{ application_id: "m1", user_id: "u1", city: TO.city, country: TO.country, start_date: NEWLY ? null : day(READ ? 112 : 190), orientation_date: NEWLY ? null : day(READ ? 106 : 184), arrive_by: null, home_airport: "LOS", dest_airport: TO.airport, booking_mode: null, facts: !READ ? {} : { visa: { where: "VFS Global, Lagos (biometrics)", book_url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html", wait: "about 4 weeks for processing", processing: "8 weeks on average", fees: [{ what: "Study permit", amount: "CAD 150", url: "https://www.canada.ca" }, { what: "Biometrics", amount: "CAD 85", url: "https://www.canada.ca" }], documents: ["Letter of acceptance", "Provincial attestation letter", "Proof of funds for a year", "Passport"], notes: [], sources: [], checked_at: ago(300) }, visa_answers: { md: "## Personal details\n- Full name: Ada Okafor\n- Passport number: (copy from your passport)\n\n## Study\n- School: University of Toronto", at: ago(300) }, sponsor_ideas: [{ organization: "Paystack", who: "Your line manager, then People and Learning", why: "Paystack publishes a learning budget for staff.", programme_url: "" }] } }],
        trip_options: [
          { id: "t1", application_id: "m1", kind: "flight", source: "monid:jinko", title: `Air Canada: LOS to ${TO.airport}`, detail: "1 stop · 18h 40m · 2 bags", price: 812, currency: "USD", starts_at: new Date(Date.now() + 102 * 86_400_000).toISOString(), ends_at: null, url: null, offer_ref: "off_1", chosen_at: null, created_at: ago(60) },
          { id: "t2", application_id: "m1", kind: "flight", source: "monid:jinko", title: `Ethiopian: LOS to ${TO.airport}`, detail: "1 stop · 21h 05m · 2 bags", price: 768, currency: "USD", starts_at: new Date(Date.now() + 102 * 86_400_000).toISOString(), ends_at: null, url: null, offer_ref: "off_2", chosen_at: null, created_at: ago(60) },
          { id: "t3", application_id: "m1", kind: "flight", source: "links", title: "Search on Google Flights", detail: null, price: null, currency: null, starts_at: null, ends_at: null, url: "https://www.google.com/travel/flights", offer_ref: null, chosen_at: null, created_at: ago(60) },
        ],
        price_watch: [{ day: day(-2), low: 801, currency: "USD" }, { day: day(-1), low: 790, currency: "USD" }, { day: day(0), low: 768, currency: "USD" }],
        sponsor_contacts: [{ id: "s1", name: "Tunde Bakare", email: "tunde@example.com", relationship: "manager", organization: "Paystack", role: "VP Partnerships", ask: "Support with tuition", status: "drafted", message_id: "msg1", reply_summary: null, pledge_usd: null, pledge_note: null, last_contacted_at: null }],
        city_picks: !READ ? [] : [
          { id: "c1", city: "toronto, canada", kind: "career", title: "Spring career fair: finance and fintech", starts_at: new Date(Date.now() + 115 * 86_400_000).toISOString(), venue: "Rotman School", url: null, price_note: "Free", tags: ["career"] },
          { id: "c2", city: "toronto, canada", kind: "community", title: "Nigerian Students' Association welcome", starts_at: new Date(Date.now() + 108 * 86_400_000).toISOString(), venue: "Hart House", url: null, price_note: "Free", tags: ["community"] },
        ],
      }
    : {};

// what the agents did for the move (lib/move-feed), and the email to a sponsor waiting to be read and sent
const MOVE_EVENTS: Record<string, unknown>[] =
  STAGE === "move"
    ? [
        { id: "me1", actor: "agent:travel", action: "travel.found", application_id: "m1", context: { low: { price: 768, currency: "USD" } }, created_at: ago(170) },
        { id: "me2", actor: "agent:visa", action: "visa.prepared", application_id: "m1", context: { fees: 2, documents: 4 }, created_at: ago(200) },
        { id: "me3", actor: "agent:sponsor", action: "email.drafted", context: { purpose: "sponsor_request", messageId: "m3" }, created_at: ago(60 * 20) },
        { id: "me4", actor: "agent:planner", action: "funding.admit_scholarships", application_id: "m1", context: { added: 1 }, created_at: ago(60 * 24 * 2) },
        { id: "me5", actor: "agent:planner", action: "offer.facts_found", application_id: "m1", context: { found: ["start_date"] }, created_at: ago(60 * 24 * 3) },
      ]
    : [];
const MOVE_DRAFTS: Record<string, unknown>[] = STAGE === "move" ? [{ id: "m3", direction: "out", status: "draft", subject: "Support for my master's at the University of Toronto", to_email: "tunde@example.com", purpose: "sponsor_request", body: "Dear Tunde, ..." }] : [];

const TABLES: Record<string, Record<string, unknown>[]> = {
  ...MOVE_TABLES,
  outcomes: ADMITS.map((a) => ({ application_id: a.id, label: "admission_verified" })),
  profiles: [{ id: "u1", profile: PROFILE, portal_details: { email: "ada@example.com", phone: "+234 800 000 0000", city: "Lagos", country: "Nigeria" }, fee_envelope_cents: 20000, digest_enabled: true, is_admin: true, plan: "pro", billing_country: "NG", email: "ada@example.com", monthly_budget_usd: null, created_at: ago(9000) }],
  documents: [
    { id: "d1", kind: "cv", filename: "Ada-Okafor-CV.pdf", status: "extracted", extracted: { summary: "CV with 7 years in fintech partnerships and business development." }, created_at: ago(5000) },
    { id: "d2", kind: "transcript", filename: "UNILAG-transcript.pdf", status: "extracting", extracted: null, created_at: ago(2) },
  ],
  approvals: [
    { id: "ap1", kind: "record_decision", title: "Georgetown says your application is complete", summary: "Recorded from an email this morning. Confirm to update the status.", payload: { link: "https://mail.google.com" }, status: "pending", urgency: 2 },
    { id: "ap2", kind: "fact_confirm", title: "Which graduation year is right?", summary: "Your CV says 2016 and your transcript says 2017.", payload: { options: ["2016", "2017"] }, status: "pending", urgency: 1 },
  ],
  applications: [...APPS, ...ADMITS],
  // the shared programme library, as the share page reads it (the programme inside each application)
  programs: APPS.map((a) => ({ ...(a as { programs: Record<string, unknown> }).programs, duration_months: 12, ielts_min: "7.0", toefl_min: 100, verified_at: ago(3000) })),
  events: [
    { id: "e0", actor: "agent:writer", action: "artifact.ready_for_user", application_id: "a2", context: { title: "Why Rice" }, created_at: ago(22) },
    { id: "e1", actor: "agent:inbox", action: "inbox.classified", context: {}, created_at: ago(4) },
    { id: "e2", actor: "agent:writer", action: "artifact.ready_for_user", context: { title: "Why Rice" }, created_at: ago(22) },
    { id: "e3", actor: "agent:runner", action: "runner.portal_found", context: {}, created_at: ago(65) },
    { id: "e4", actor: "agent:recon", action: "recon.discovered", context: {}, created_at: ago(190) },
    { id: "e5", actor: "user", action: "application.packet_approved", context: {}, created_at: ago(300) },
    // setup, screen by screen (People › Growth: lib/setup-funnel): Ada went through every screen
    ...["setup.what", "setup.where", "setup.matches", "setup.whatsapp", "whatsapp.linked", "setup.connect", "setup.done"].map((action, i) => ({ id: `s${i}`, user_id: "u1", actor: "user", action, context: {}, created_at: ago(8999 - i) })),
    ...MOVE_EVENTS,
  ],
  messages: [
    { id: "m1", direction: "in", subject: "Your application is complete", body: "Thank you for applying to the MS in Business Analytics. Your file is now with the committee.", purpose: "other", sent_at: ago(240), status: "received", threads: { application_id: "a6" } },
    { id: "m2", direction: "out", status: "scheduled", subject: "Application fee waiver request", to_email: "admissions@rice.edu", send_after: new Date(Date.now() + 6 * 60_000).toISOString(), body: "Dear Admissions team, ..." },
    ...MOVE_DRAFTS,
  ],
  ripcords: [],
  jobs: [
    { id: "j1", status: "running", agent: "writer", task: "draft", payload: {}, last_error: null },
    { id: "j2", status: "done", agent: "recon", task: "discover", payload: {}, last_error: null, created_at: ago(9), result: { regions: ["us", "uk"] } },
    { id: "j3", status: "done", agent: "recon", task: "discover_region", payload: {}, last_error: null, created_at: ago(8) },
    { id: "j4", status: "running", agent: "recon", task: "discover_region", payload: {}, last_error: null, created_at: ago(8) },
    ...Array.from({ length: 6 }, (_, i) => ({ id: `jr${i}`, status: i < 4 ? "done" : "queued", agent: "recon", task: "research_program", payload: {}, last_error: null, created_at: ago(5) })),
  ],
  digests: [
    {
      id: "wk1",
      created_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
      content: {
        kind: "weekly",
        week_of: "2026-10-26",
        next_on: "2026-11-02",
        headline: "Morning, Ada. Two things stand between you and your first submission.",
        working: "Your essays are in good shape. The agents drafted **6 essays** this week and you approved **4**, and Brandeis registered you for the webinar that unlocks its **$75 fee waiver**.",
        pivot: "So the question isn't whether your applications are good. It's what's stopping them from going in.",
        items: [
          { title: "Edinburgh closes in 7 days and is waiting on you", body: "The portal agents filled **84 answers** and stopped at one question your profile doesn't answer: your **country of birth**. Answer it and they finish the application the same day.", label: "Answer it", action: "chat:Edinburgh's portal is asking for my country of birth" },
          { title: "Two essays are ready for your review", body: "Rice's **Why Rice** essay and Toronto's statement are drafted and fact-checked. Rice closes in **9 days**; signing this week keeps a few days spare.", label: "Review essays", action: "open:/applications" },
          { title: "Your form details are missing", body: "**4 portals** will ask for your phone, date of birth and address. Filling them in once stops the agents from pausing on every portal.", label: "Fill details", action: "open:/profile?tab=details" },
        ],
        stats: [
          { value: "1", label: "submitted this week" },
          { value: "3", label: "school replies this week" },
          { value: "2", label: "essays to review" },
          { value: "7", label: "days to University of Edinburgh" },
        ],
        closing: "Clearing all three takes about 20 minutes and gets Edinburgh in before the deadline. Do nothing and Edinburgh waits on the one answer while the clock runs.",
      },
    },
  ],
  followups: [
    { id: "fu1", title: "Graduate admissions webinar", school: "Brandeis University", kind: "register_event", status: "done", event_start: new Date(Date.now() + 5 * 86_400_000).toISOString(), deadline: null, url: "https://example.com", why: "Attending unlocks the application fee waiver.", result_note: "registered", application_id: "a2" },
    { id: "fu2", title: "Claim your fee waiver", school: "University of Rochester", kind: "claim_fee_waiver", status: "working", event_start: null, deadline: day(16), url: "https://example.com", why: "Waives the $75 application fee.", result_note: null, application_id: null },
  ],
  notifications: [
    { id: "n1", kind: "setup", title: "Fill in your form details", body: "Every application form asks for these: phone (with country code), date of birth, address line 1, city, country.", href: "/profile?tab=details&setup=1", action_label: "Fill in details", urgent: true, created_at: ago(3), read_at: null, resolved_at: null },
    { id: "n2", kind: "setup", title: "Add your transcript", body: "Almost every application asks for it, and agents read your grades and courses from it.", href: "/documents", action_label: "Upload transcript", urgent: false, created_at: ago(3), read_at: null, resolved_at: null },
    { id: "n3", kind: "info", title: "Edinburgh wrote to you", body: "They ask for your transcript by Friday. Your reply is ready to read.", href: "/messages", action_label: "Read it", urgent: false, created_at: ago(200), read_at: ago(100), resolved_at: null },
    { id: "n4", kind: "reminder", title: "Rice is ready to sign", body: null, href: "/applications/a2", action_label: "Open the application", urgent: false, created_at: ago(1500), read_at: ago(1400), resolved_at: null },
  ],
  // the page an applicant shares with family (app/p/[token])
  progress_links: [{ id: "pl1", user_id: "u1", token: "sample-progress-link-0001", created_at: ago(5000), revoked_at: null }],
  grants: [
    { capability: "research", mode: "auto", undo_seconds: 0 },
    { capability: "draft", mode: "auto", undo_seconds: 0 },
    { capability: "email.new_contact", mode: "approve", undo_seconds: 600 },
    { capability: "submit", mode: "auto", undo_seconds: 0 },
    { capability: "sign", mode: "approve", undo_seconds: 0 },
  ],
  credit_grants: [
    { user_id: "u1", source: "pack", amount: 60, remaining: 15, expires_at: new Date(Date.now() + 18 * 86_400_000).toISOString(), reference: "pack_1", created_at: ago(60 * 24 * 12) },
    { user_id: "u1", source: "invite", amount: 10, remaining: 10, expires_at: null, reference: "invite_1", created_at: ago(60 * 24 * 20) },
    { user_id: "u1", source: "grant", amount: 25, remaining: 0, expires_at: null, reference: "welcome", created_at: ago(60 * 24 * 40) },
  ],
  credit_uses: [
    { user_id: "u1", kind: "application", ref: "a1", amount: 10, status: "held", created_at: ago(60 * 24 * 2), settled_at: null },
    ...Array.from({ length: 5 }, (_, i) => ({ user_id: "u1", kind: "check", ref: `c${i}`, amount: 1, status: "spent", created_at: ago(60 * 24 * 5 + i), settled_at: null })),
    { user_id: "u1", kind: "application", ref: "a6", amount: 10, status: "spent", created_at: ago(60 * 24 * 11), settled_at: ago(60 * 24 * 9) },
    { user_id: "u1", kind: "application", ref: "a8", amount: 10, status: "released", created_at: ago(60 * 24 * 14), settled_at: ago(60 * 24 * 13) },
  ],
  mail_accounts: [{ email: "ada@example.com", status: "active", last_error: null }],
  runner_tokens: [],
  portal_accounts: [
    { id: "pa3", user_id: "u1", application_id: "a10", portal_host: "gradcas2027.cas.myliaison.com", login_email: "ada@example.com", status: "created", created_at: ago(20), applications: { id: "a10", portal_url: "https://gradcas2027.cas.myliaison.com/", programs: { name: "MBA", schools: { name: "Missouri State University" } } } },
    { id: "pa1", user_id: "u1", application_id: "a3", portal_host: "apply.rotman.utoronto.ca", login_email: "ada@example.com", status: "created", created_at: ago(400), applications: { id: "a3", portal_url: "https://apply.rotman.utoronto.ca", programs: { name: "MFRM", schools: { name: "University of Toronto, Rotman" } } } },
    { id: "pa2", user_id: "u1", application_id: "a6", portal_host: "gradapply.georgetown.edu", login_email: "ada.okafor", status: "verified", created_at: ago(3000), applications: { id: "a6", portal_url: null, programs: { name: "MSBA", schools: { name: "Georgetown McDonough" } } } },
  ],
  recommenders: [{ name: "Tunde Bakare", email: "tunde@example.com", title: "VP Partnerships", organization: "Paystack", relationship: "Manager", phone: null }],
  interview_turns: [
    { session_id: "s1", role: "agent", content: "Let's start with your work. What's the result you're proudest of at Paystack?", created_at: ago(30) },
    { session_id: "s1", role: "user", content: "Growing the merchant base from two thousand to eleven thousand in three years.", created_at: ago(29) },
    { session_id: "s1", role: "agent", content: "That's a strong number. What did you personally change to make that happen?", created_at: ago(28) },
  ],
  // the funding catalog's public pages (/funding), from real records of the catalog
  funding_opportunities: [
    { slug: "gavin-teague-memorial-scholarship-a49ed1", name: "Gavin Teague Memorial Scholarship", category: "scholarship", sponsor: "RMIT University", institution: "RMIT University", provider_type: "university", host_countries: ["AU"], levels: ["bachelor", "vocational"], deadline: day(21), status: "open", amount_min: null, amount_max: 1300, currency: "AUD", amount_period: "one_off", amount_note: null, full_funding: null, checked_at: ago(60 * 24 * 3), intl_eligible: true, review_state: "auto_verified", description: "Supports a student studying engineering at RMIT who shows commitment to their studies and community.", eligibility: null, requirements: {}, documents: [], covers: [], nationalities: [], application_mode: "direct", url: "https://www.rmit.edu.au/scholarships/coursework/gavin-teague", apply_url: null, source_url: "https://search.studyaustralia.gov.au/", contact_emails: [], funding_sources: { name: "Study Australia scholarship search", url: "https://search.studyaustralia.gov.au/", publisher: "Australian Government" } },
    { slug: "prussian-cultural-heritage-foundation-grant-programme-1bfb52", name: "Prussian Cultural Heritage Foundation: Grant Programme", category: "grant", sponsor: "Prussian Cultural Heritage Foundation", institution: null, provider_type: "foundation", host_countries: ["DE"], levels: ["phd", "postdoc"], deadline: day(48), status: "open", amount_min: 1300, amount_max: 1600, currency: "EUR", amount_period: "per_month", amount_note: null, full_funding: null, checked_at: ago(60 * 24 * 5), intl_eligible: true, review_state: "auto_verified", description: "Research stays at the foundation's museums, libraries, archives and research institutes in Berlin for doctoral candidates and post-doctoral researchers from abroad.\nA one-off travel allowance of 500 EUR may be granted.", eligibility: null, requirements: { age_max: 35 }, documents: ["A research proposal", "Two letters of reference"], covers: ["stipend", "travel"], nationalities: [], application_mode: "direct", url: "https://www.daad.de/", apply_url: null, source_url: "https://www.daad.de/", contact_emails: [], funding_sources: { name: "DAAD scholarship database", url: "https://www.daad.de/", publisher: "German Academic Exchange Service" } },
    { slug: "david-d-miller-computer-science-scholarship-79b60f", name: "David D. Miller Computer Science Scholarship", category: "scholarship", sponsor: "Bemidji State University", institution: "Bemidji State University", provider_type: "university", host_countries: ["US"], levels: ["bachelor"], deadline: day(90), status: "open", amount_min: 1000, amount_max: 1000, currency: "USD", amount_period: null, amount_note: "$1,000.00", full_funding: null, checked_at: ago(60 * 24 * 2), intl_eligible: true, review_state: "auto_verified", description: "For computer science students at Bemidji State, including international students.", eligibility: null, requirements: { gpa_min: 3 }, documents: [], covers: [], nationalities: [], application_mode: "via_university", url: "https://bemidjistate.academicworks.com/opportunities/8911", apply_url: null, source_url: "https://bemidjistate.academicworks.com/opportunities/8911", contact_emails: [], funding_sources: { name: "University scholarship portals on AcademicWorks", url: "https://www.blackbaud.com/", publisher: "each university" } },
    { slug: "kitami-city-scholarship-for-foreign-students-a5eb64", name: "Kitami City Scholarship for Foreign Students", category: "scholarship", sponsor: "Kitami City", institution: null, provider_type: "government", host_countries: ["JP"], levels: ["bachelor", "master", "phd"], deadline: null, status: "rolling", amount_min: 200000, amount_max: 200000, currency: "JPY", amount_period: "per_year", amount_note: null, full_funding: null, checked_at: ago(60 * 24 * 9), intl_eligible: true, review_state: "auto_verified", description: "For international students living in Kitami City and enrolled at a school there.", eligibility: null, requirements: {}, documents: [], covers: [], nationalities: [], application_mode: "via_university", url: "https://www.city.kitami.lg.jp/", apply_url: null, source_url: "https://www.studyinjapan.go.jp/", contact_emails: [], funding_sources: { name: "JASSO scholarship pamphlet", url: "https://www.studyinjapan.go.jp/", publisher: "JASSO" } },
  ],
  user_funding: [
    { id: "f1", fit: "strong", why: "Rewards fintech founders and operators from Africa.", status: "identified", application_id: null, amount_awarded_usd: null, applications: null, funding_opportunities: { name: "Mastercard Foundation Scholars", sponsor: "Mastercard Foundation", url: null, amount_note: "Full tuition and living costs", deadline: day(45), eligibility: "African citizens", intl_eligible: true, levels: ["master"], host_countries: ["CA"] } },
    { id: "f2", fit: "possible", why: "Development-related master's for professionals with two years' experience.", status: "applied", application_id: null, amount_awarded_usd: null, applications: null, funding_opportunities: { name: "DAAD EPOS Development-Related Postgraduate Courses", sponsor: "DAAD", url: null, amount_note: "€992 a month", deadline: day(20), eligibility: "Professionals from developing countries", intl_eligible: true, levels: ["master"], host_countries: ["DE"] } },
    { id: "f3", fit: "strong", why: "Leadership record and the two years' work Chevening asks for.", status: "awarded", application_id: null, amount_awarded_usd: 42000, applications: null, funding_opportunities: { name: "Chevening Scholarship", sponsor: "UK Foreign, Commonwealth & Development Office", url: null, amount_note: "Full funding", deadline: day(-30), eligibility: "Two years' work experience", intl_eligible: true, levels: ["master"], host_countries: ["GB"] } },
    { id: "f4", fit: "long_shot", why: "A research master's in data science.", status: "declined", application_id: null, amount_awarded_usd: null, applications: null, funding_opportunities: { name: "Erasmus Mundus Joint Master in Data Science", sponsor: "European Commission", url: null, amount_note: "€1,400 a month", deadline: day(60), eligibility: null, intl_eligible: true, levels: ["master"], host_countries: ["FR", "DE"] } },
  ],
  threads: [
    {
      id: "t1", subject: "Application fee waiver request", created_at: ago(3000), application_id: "a2",
      contacts: { name: "Rice Admissions", email: "admissions@rice.edu" },
      applications: { programs: { schools: { name: "Rice University, Jones School" } } },
      messages: [
        { id: "mm1", direction: "out", subject: "Application fee waiver request", body: "Dear Admissions team,\n\nI'm applying to the full-time MBA for Fall 2027 and would like to ask whether a fee waiver is available for applicants from Nigeria...\n\nKind regards,\nAda Okafor", status: "sent", to_email: "admissions@rice.edu", purpose: "fee_waiver", send_after: null, sent_at: ago(2900), created_at: ago(3000) },
        { id: "mm2", direction: "in", subject: "Re: Application fee waiver request", body: "Hi Ada,\n\nThanks for reaching out. We've applied a fee waiver to your application. You'll see it at checkout.\n\nBefore we can review your file, please upload an unofficial transcript to the portal by November 1.\n\nBest,\nMaria Lopez\nJones School Admissions", summary: "Rice waived your application fee and asks for an unofficial transcript before review.", from_email: "mlopez@rice.edu", from_name: "Maria Lopez", action_needed: "upload an unofficial transcript", due_date: day(8), read_at: null, status: "sent", to_email: null, purpose: "fee_waiver_reply", send_after: null, sent_at: ago(240), created_at: ago(240) },
      ],
    },
    {
      id: "t3", subject: "Interview availability", created_at: ago(100), application_id: "a2",
      contacts: { name: "Rice Admissions", email: "admissions@rice.edu" },
      applications: { programs: { schools: { name: "Rice University, Jones School" } } },
      messages: [{ id: "mm6", direction: "in", subject: "Interview availability", body: "Hi Ada, we'd like to invite you to interview. Please pick a slot by November 5.", summary: "Rice invites you to interview; pick a slot by November 5.", from_email: "interviews@rice.edu", from_name: "Jones Interviews", action_needed: "pick an interview slot", due_date: day(12), read_at: null, status: "sent", to_email: null, purpose: "interview_invite", send_after: null, sent_at: ago(90), created_at: ago(90) }],
    },
    {
      id: "t2", subject: "Question about scholarship deadlines", created_at: ago(60), application_id: "a4",
      contacts: { name: null, email: "gradadmissions@bu.edu" },
      applications: { programs: { schools: { name: "Boston University Questrom" } } },
      messages: [{ id: "mm4", direction: "in", subject: "Merit scholarships", body: "Dear Ada, all Round 1 applicants are considered automatically.", summary: "All Round 1 applicants are considered for merit scholarships automatically.", from_email: "gradadmissions@bu.edu", from_name: null, action_needed: null, due_date: null, read_at: ago(30), status: "sent", to_email: null, purpose: "info_or_marketing", send_after: null, sent_at: ago(9000), created_at: ago(9000) }, { id: "mm5", direction: "out", subject: "Re: Merit scholarships", body: "Thank you. Could you also confirm whether the GMAT can be waived for applicants with seven years of experience?", status: "draft", to_email: "gradadmissions@bu.edu", purpose: "reply", send_after: null, sent_at: null, created_at: ago(20) }, { id: "mm3", direction: "out", subject: "Question about scholarship deadlines", body: "Hello, could you confirm whether Round 1 applicants are automatically considered for merit scholarships?", status: "scheduled", to_email: "gradadmissions@bu.edu", purpose: "scholarship_inquiry", send_after: new Date(Date.now() + 5 * 60_000).toISOString(), sent_at: null, created_at: ago(2) }],
    },
  ],
  agent_runs: [],
  // the creator studio (app/creator): AM_PREVIEW_CREATOR=none shows the application, =pending the wait
  get creators() {
    const st = process.env.AM_PREVIEW_CREATOR;
    if (st === "none") return [];
    return [{ id: "c1", user_id: "u1", name: "Tolu Adeyemi", phone: "+234 803 000 0000", handles: { tiktok: "@tolu.abroad", instagram: "@tolu.abroad" }, audience: "Study-abroad tips for Nigerian graduates, mostly final-year students and young professionals.", followers: "48,000 on TikTok", status: st === "pending" ? "pending" : "active", rate_ngn: 350, note: null, created_at: ago(60 * 24 * 20), approved_at: ago(60 * 24 * 18) }];
  },
  creator_links: [
    { id: "l1", creator_id: "c1", code: "tolu-tiktok", label: "TikTok bio", created_at: ago(60 * 24 * 18) },
    { id: "l2", creator_id: "c1", code: "tolu-ig", label: "Instagram", created_at: ago(60 * 24 * 9) },
  ],
  creator_posts: [
    { id: "p1", creator_id: "c1", url: "https://www.tiktok.com/@tolu.abroad/video/7300000000000000001", platform: "TikTok", title: "I tried an AI that finds scholarships", posted_on: day(-20), status: "approved", note: null, created_at: ago(60 * 24 * 20) },
    { id: "p2", creator_id: "c1", url: "https://www.tiktok.com/@tolu.abroad/video/7300000000000000002", platform: "TikTok", title: "Uploading my CV and what it found", posted_on: day(-13), status: "approved", note: null, created_at: ago(60 * 24 * 13) },
    { id: "p3", creator_id: "c1", url: "https://www.instagram.com/reel/Cx0000000/", platform: "Instagram", title: "My UK shortlist", posted_on: day(-3), status: "submitted", note: null, created_at: ago(60 * 24 * 3) },
  ],
  creator_banks: [{ creator_id: "c1", currency: "NGN", method: "bank", account_name: "Toluwani Adeyemi", label: "Guaranty Trust Bank (GTBank), ending 4821", updated_at: ago(60 * 24 * 15) }],
  creator_withdrawals: [
    { id: "w2", creator_id: "c1", amount_ngn: 10000, amount_usd: 7.4, currency: "NGN", amount_local: 10000, status: "pending", reference: null, note: null, requested_at: ago(180), processed_at: null, bank: { currency: "NGN", method: "bank", account_name: "Toluwani Adeyemi", label: "Guaranty Trust Bank (GTBank), ending 4821" } },
    { id: "w1", creator_id: "c1", amount_ngn: 35000, amount_usd: null, currency: null, amount_local: null, status: "paid", reference: "GTB-000231884", note: null, requested_at: ago(60 * 24 * 8), processed_at: ago(60 * 24 * 8 - 300), bank: { currency: "NGN", method: "bank", account_name: "Toluwani Adeyemi", label: "Guaranty Trust Bank (GTBank), ending 4821" } },
  ],
};

// what a stage changes: nothing waits for somebody who hasn't started, or on a quiet day
const QUIET = NEW || STAGE === "quiet";
if (QUIET) Object.assign(TABLES, { approvals: [], followups: [], messages: [], notifications: [], jobs: [] });
if (NEW) Object.assign(TABLES, { events: [], digests: [], threads: [], portal_accounts: [] }, { profiles: TABLES.profiles.map((p) => ({ ...p, plan: "free" })) });
if (STAGE === "cv") {
  TABLES.documents = [];
  TABLES.profiles = TABLES.profiles.map((p) => ({ ...p, profile: { ...PROFILE, education: [], work: [], stories: [] } }));
  TABLES.notifications = [{ id: "n1", kind: "setup", dedupe_key: "setup:cv", title: "Add your CV", body: "One upload: the agents build most of your profile and your forms from it, so there's less to type.", href: "/documents", action_label: "Upload CV", urgent: false, created_at: ago(30), read_at: null, resolved_at: null }];
}
if (STAGE === "finding")
  TABLES.jobs = [
    { id: "j1", status: "done", agent: "recon", task: "discover", created_at: ago(9), run_at: ago(9), result: { regions: ["canada", "uk", "us"] } },
    ...Array.from({ length: 12 }, (_, n) => ({ id: `jr${n}`, status: n < 4 ? "done" : "queued", agent: "recon", task: "research_program", payload: {}, last_error: null, created_at: ago(5), run_at: ago(5) })),
  ];
if (STAGE === "essays") {
  const applications = { status: "preparing", target_deadline: day(20), programs: { name: "Full-time MBA", degree: "MBA", schools: { name: "Boston University Questrom" } } };
  TABLES.portal_questions = ["Which merchant from your years at Paystack do you still think about, and what happened with them?", "What did you try that didn't work, and what did you do next?", "What made you look at Questrom, and not another school in Boston?"].map((question, n) => ({ id: `q${n}`, user_id: "u1", application_id: "a4", question, field_type: "essay", options: [], sheet_key: "essay:Why Questrom-essay", status: "open", created_at: ago(90), applications }));
  TABLES.jobs = [...TABLES.jobs, { id: "jh", status: "queued", agent: "writer", task: "draft", payload: { artifactId: "Why Questrom-essay", round: 1, hold: true }, run_at: new Date(Date.now() + 2 * 86_400_000).toISOString(), last_error: null, created_at: ago(90) }];
  TABLES.notifications = [{ id: "n0", kind: "setup", dedupe_key: "essay-questions:a4", title: "3 short questions before your Boston essay", body: "Your agents write from your answers, so the essay is about you. A few lines for each is enough, and your first draft comes after.", href: "/applications/a4#questions", action_label: "Answer them", urgent: true, created_at: ago(90), read_at: null, resolved_at: null }, ...TABLES.notifications];
}
if (STAGE === "paused") TABLES.ripcords = [{ id: "r1", active: true, scope_kind: "all", created_at: ago(60 * 24 * 4) }];
if (STAGE === "down") TABLES.billing_settings = [{ key: "ai_tripped_at", value: ago(60) }, { key: "ai_probe_ok_at", value: ago(60 * 24 * 13) }];

// the creator studio's database functions (supabase/migrations/0035), answered from made-up numbers
const lagosDay = (n: number) => new Date(Date.now() + 3600_000 + n * 86_400_000).toISOString().slice(0, 10);
const RPC: Record<string, () => unknown> = {
  credit_balance: () => (STAGE === "cv" ? 4 : 25),
  creator_qualify: () => 0,
  creator_qualify_v2: () => 0,
  creator_pilot_tick: () => ({}),
  creator_pack_refunded: () => 1,
  creator_balance_usd: () => [{ creator_id: "c1", onboarded: 41, packs: 6, held_usd: 9.5, released_usd: 28, withdrawn_usd: 7.4, payable_usd: 20.6 }],
  creator_link_stats: () => [
    { link_id: "l1", visits: 6310, visits_since: 3890, signups: 731, qualified: 641, qualified_since: 344 },
    { link_id: "l2", visits: 902, visits_since: 902, signups: 121, qualified: 111, qualified_since: 68 },
  ],
  creator_funnel: () => [{ signups: 498, with_cv: 451, with_profile: 433, qualified: 412, duplicates: 9 }],
  creator_funnel_v2: () => [{ signups: 58, with_cv: 49, with_profile: 43, qualified: 41, duplicates: 2 }],
  creator_daily: () =>
    Array.from({ length: 30 }, (_, i) => {
      const w = Math.sin(i / 3) * 0.4 + 1 + i / 30;
      return { day: lagosDay(i - 29), visits: Math.round(120 * w + (i % 7 === 2 ? 160 : 0)), signups: Math.round(17 * w), qualified: Math.round(13 * w + (i % 7 === 2 ? 12 : 0)) };
    }),
  creator_months: () => [
    { creator_id: "c1", month: lagosDay(0).slice(0, 7), qualified: 412, base: 412 * 350 },
    { creator_id: "c1", month: lagosDay(-31).slice(0, 7), qualified: 340, base: 340 * 350 },
  ],
  creator_referral_list: () =>
    Array.from({ length: 14 }, (_, i) => ({
      id: `r${i}`,
      creator_id: "c1",
      user_id: null,
      created_at: ago(i * 190 + 20),
      status: i === 3 ? "duplicate" : i % 4 === 1 ? "pending" : "qualified",
      reason: i === 3 ? "Same device as an earlier sign-up" : null,
      qualified_at: i % 4 === 1 || i === 3 ? null : ago(i * 190),
      earn_ngn: i % 4 === 1 || i === 3 ? 0 : 350,
      link_id: i % 3 ? "l1" : "l2",
      has_cv: i % 4 !== 1 || i % 8 === 1,
      has_profile: i % 4 !== 1,
      initial: "ABCDEFGHIJKLMN"[i],
      email: null,
    })),
  creator_referral_list_usd: () =>
    Array.from({ length: 14 }, (_, i) => ({
      id: `r${i}`,
      creator_id: "c1",
      user_id: null,
      created_at: ago(i * 190 + 20),
      status: i === 3 ? "duplicate" : i % 4 === 1 ? "pending" : "qualified",
      reason: i === 3 ? "Same device as an earlier sign-up" : null,
      qualified_at: i % 4 === 1 || i === 3 ? null : ago(i * 190),
      earn_usd: i % 4 === 1 || i === 3 ? 0 : 0.5,
      release_at: i % 4 === 1 || i === 3 ? null : new Date(Date.now() + (14 * 1440 - i * 190) * 60_000).toISOString(),
      pack_usd: i % 5 === 0 ? 2 : 0,
      pack_status: i % 5 === 0 ? "held" : "none",
      pack_release_at: i % 5 === 0 ? new Date(Date.now() + (14 * 1440 - i * 150) * 60_000).toISOString() : null,
      link_id: i % 3 ? "l1" : "l2",
      has_cv: i % 4 !== 1 || i % 8 === 1,
      has_profile: i % 4 !== 1,
      initial: "ABCDEFGHIJKLMN"[i],
      email: null,
    })),
  creator_overview: () => [{ creator_id: "c1", visits_since: 4792, signups_since: 498, qualified_since: 412, signups_all: 852, qualified_all: 752, paid: 35000, pending: 10000, posts_since: 3, last_post: day(-3) }],
};

type Row = Record<string, unknown>;
class Query implements PromiseLike<{ data: unknown; count: number | null; error: null }> {
  private rows: Row[];
  private head = false;
  private one: "single" | "maybe" | null = null;
  private max: number | null = null;
  constructor(table: string) {
    this.rows = [...(TABLES[table] ?? [])];
  }
  private filter(fn: (r: Row) => boolean) {
    this.rows = this.rows.filter(fn);
    return this;
  }
  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (opts?.head) this.head = true;
    return this;
  }
  eq(col: string, v: unknown) {
    if (col.includes("->")) {
      const [base, key] = col.split("->>");
      return this.filter((r) => !(base in r) || (r[base] as Record<string, unknown> | null)?.[key] === v);
    }
    return this.filter((r) => !(col in r) || r[col] === v);
  }
  neq(col: string, v: unknown) {
    return this.filter((r) => !(col in r) || r[col] !== v);
  }
  in(col: string, vs: unknown[]) {
    return this.filter((r) => !(col in r) || vs.includes(r[col]));
  }
  is(col: string, v: unknown) {
    return this.filter((r) => !(col in r) || r[col] === v);
  }
  not(col: string, op: string, v: string) {
    if (op === "in") {
      const vs = v.replace(/[()]/g, "").split(",");
      return this.filter((r) => !(col in r) || !vs.includes(String(r[col])));
    }
    if (op === "like") {
      const re = new RegExp("^" + v.replace(/%/g, ".*") + "$");
      return this.filter((r) => !(col in r) || !re.test(String(r[col])));
    }
    return this;
  }
  ilike(col: string, v: string) {
    const re = new RegExp("^" + v.replace(/%/g, ".*") + "$", "i");
    return this.filter((r) => col in r && re.test(String(r[col] ?? "")));
  }
  like(col: string, v: string) {
    return this.ilike(col, v);
  }
  // only the one that leaves out questions asked for an essay (lib/portal-questions FORMS)
  or(q = "") {
    const not = q.match(/^field_type\.is\.null,field_type\.neq\.(\w+)$/)?.[1];
    return not ? this.filter((r) => r.field_type !== not) : this;
  }
  gte() {
    return this;
  }
  gt() {
    return this;
  }
  lt() {
    return this;
  }
  lte() {
    return this;
  }
  order() {
    return this;
  }
  range() {
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }
  // writes are accepted and ignored
  insert() {
    return this;
  }
  update() {
    return this;
  }
  upsert() {
    return this;
  }
  delete() {
    return this;
  }
  then<A, B>(ok?: ((v: { data: unknown; count: number | null; error: null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    const rows = this.max != null ? this.rows.slice(0, this.max) : this.rows;
    const data = this.head ? null : this.one ? (rows[0] ?? null) : rows;
    return Promise.resolve({ data, count: this.rows.length, error: null as null }).then(ok, bad);
  }
}

export function previewClient() {
  return {
    from: (t: string) => new Query(t),
    rpc: async (name: string) => ({ data: RPC[name]?.() ?? null, error: null }),
    auth: { getUser: async () => ({ data: { user: PREVIEW_USER }, error: null }), admin: { getUserById: async () => ({ data: { user: PREVIEW_USER }, error: null }) } },
    storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: null }), list: async () => ({ data: [], error: null }) }) },
  };
}

export const PREVIEW_USER = { id: "u1", email: "ada@example.com" } as unknown as User;
