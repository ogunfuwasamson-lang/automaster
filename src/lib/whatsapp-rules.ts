import type { Task, TodayInput } from "@/lib/today";
import { inSentence } from "@/lib/doc-checklist";
import { bestWhatsApp } from "@/lib/best-rules";

// WhatsApp updates (founder, 26 nov 2026; widened 6 dec 2026 to every kind of stop): a message when something needs
// the applicant, about that one thing, at most one we start a day, never while they're using Ivyward. each kind of
// message is one of the utility templates approved in WhatsApp Manager (names below). pure, so it's tested.

export const IVYWARD_WHATSAPP = "2349110312103"; // Ivyward's number, for wa.me links
export const TEMPLATES = {
  sign: "application_ready_to_sign", // {{1}} first name, {{2}} school. no button
  doc: "application_document_needed", // {{1}}, {{2}} school, {{3}} the document; button: the application
  deadline: "application_deadline_reminder", // {{1}}, {{2}} school, {{3}} the date; button: the application
  admission: "admission_letter_needed", // {{1}}, {{2}} school; button: the application
  shortlist: "shortlist_ready", // {{1}} first name, {{2}} how many programmes. no button: they reply "shortlist"
  // {{1}} first name, {{2}} their email, masked; quick reply "Connect" carrying their IVY code. (connect_whatsapp, worded
  // as "tap to confirm, ignore if this wasn't you", was rejected as INCORRECT_CATEGORY: it read as identity checking)
  connect: "whatsapp_optin_confirm",
  // after an admission (0041): utility templates Ivyward submits itself (TEMPLATE_DEFS)
  decision: "decision_check", // {{1}}, {{2}} school; quick replies carry the answer (dec:<application>:<answer>)
  reply: "offer_reply_reminder", // {{1}}, {{2}} school, {{3}} the date
  step: "move_step_due", // {{1}}, {{2}} the city, {{3}} when, {{4}} the step
  fare: "flight_fare_update", // {{1}}, {{2}} the city, {{3}} the fare
  sponsor: "sponsor_replied", // {{1}}, {{2}} who replied
  // before submission (founder's plan, 6 dec 2026): Ivyward submits these itself (TEMPLATE_DEFS)
  questions: "application_form_questions", // {{1}}, {{2}} school, {{3}} how many; quick reply "Answer here" (payload: questions)
  check: "application_form_check", // {{1}}, {{2}} school; button: the application (its live browser)
  step_needed: "application_needs_step", // {{1}}, {{2}} school; button: the application
  credits: "agents_paused_credits", // {{1}}; button: the credits page
  submitted: "application_submitted", // {{1}}, {{2}} school; button: the application
  weekly: "weekly_applications_update", // {{1}}, {{2}} where things stand, {{3}} the next step
  // their best matches (lib/best-matches): {{1}}, {{2}} the programmes, {{3}} the scholarships, {{4}} the first closing
  // date; button: the shortlist. Ivyward submits it itself; until Meta approves it, the weekly update carries the same
  matches: "closest_matches_update",
  // before an essay is written (lib/essay-ask): {{1}}, {{2}} school, {{3}} "4 short answers"; quick reply "Answer here"
  essay: "essay_questions",
} as const;

// templates Ivyward submits to Meta itself (agents/whatsapp "templates"): what each says, with an example for review.
// a template is used only once Meta has approved it (lib/whatsapp approvedTemplates)
// url: one link button, to a page on Ivyward ({{1}} is the path the message fills in)
export type TemplateDef = { name: string; category: "UTILITY"; body: string; example: string[]; quickReplies?: string[]; url?: { text: string; example: string } };
export const TEMPLATE_DEFS: TemplateDef[] = [
  {
    name: TEMPLATES.shortlist,
    category: "UTILITY",
    body: "Hi {{1}}, your Ivyward shortlist is ready: {{2}} programmes checked against your record, each with its deadline and funding. Reply *shortlist* to see them here.",
    example: ["Abebe", "8"],
  },
  // linking without leaving the website (founder, 30 nov 2026: 50 of 132 people who reached the WhatsApp step in
  // three days never sent their code). they type their number, this arrives, one tap links it
  {
    name: TEMPLATES.connect,
    category: "UTILITY",
    // confirming the opt-in they gave on the website, which Meta counts as utility
    body: "Hi {{1}}, thanks for opting in to WhatsApp updates from Ivyward for your account {{2}}. Tap Connect to get updates about your applications in this chat. Reply STOP at any time to opt out.",
    example: ["Abebe", "ab•••@gmail.com"],
    quickReplies: ["Connect"],
  },
  // after an admission: each is about the applicant's own application or the move it leads to (utility, about 1c)
  {
    name: TEMPLATES.decision,
    category: "UTILITY",
    body: "Hi {{1}}, decisions from {{2}} are usually out by now. Have you heard about your application? Tap your answer so your agents can plan the next step.",
    example: ["Abebe", "University College London"],
    quickReplies: ["Admitted", "Waitlisted", "Not admitted", "Not yet"],
  },
  {
    name: TEMPLATES.reply,
    category: "UTILITY",
    body: "Hi {{1}}, your offer from {{2}} needs your reply by {{3}}. Compare your offers and accept the one you choose on Ivyward.",
    example: ["Abebe", "University of Toronto", "15 April 2027"],
  },
  {
    name: TEMPLATES.step,
    category: "UTILITY",
    body: "Hi {{1}}, a step in your move to {{2}} is due {{3}}: {{4}}. Your plan on Ivyward has the details and the official links.",
    example: ["Abebe", "Toronto", "on 12 June", "book your visa appointment"],
  },
  {
    name: TEMPLATES.fare,
    category: "UTILITY",
    body: "Hi {{1}}, the flight your agents are watching to {{2}} dropped to {{3}}. Fares change fast: see your options on Ivyward.",
    example: ["Abebe", "Toronto", "USD 742"],
  },
  {
    name: TEMPLATES.sponsor,
    category: "UTILITY",
    body: "Hi {{1}}, {{2}} replied to your request for support with your studies. Read the reply in your Messages on Ivyward.",
    example: ["Abebe", "Ada Obi"],
  },
  // before submission: each is about an application the applicant signed, or the work on it (utility)
  {
    name: TEMPLATES.questions,
    category: "UTILITY",
    body: "Hi {{1}}, the {{2}} application form asks {{3}} things your profile doesn't answer yet, so your agents have paused it there. Tap Answer here and I'll ask them one at a time.",
    example: ["Abebe", "University of Toronto", "2"],
    quickReplies: ["Answer here"],
  },
  {
    name: TEMPLATES.check,
    category: "UTILITY",
    body: "Hi {{1}}, the {{2}} application form wants to check that a person is there before your agents can carry on. Open your application and pass the check in the live browser. It takes about a minute.",
    example: ["Abebe", "McGill University"],
    url: { text: "Open application", example: "applications/0d7c2a1e" },
  },
  {
    name: TEMPLATES.step_needed,
    category: "UTILITY",
    body: "Hi {{1}}, your {{2}} application form is waiting on a step only you can do. Open your application to see what it needs, and your agents carry on from there.",
    example: ["Abebe", "Imperial College London"],
    url: { text: "Open application", example: "applications/0d7c2a1e" },
  },
  {
    name: TEMPLATES.credits,
    category: "UTILITY",
    body: "Hi {{1}}, your agents have paused the work on your applications because your Ivyward account is out of credits. Add credits, or invite a friend so you both get some, and they pick up where they stopped.",
    example: ["Abebe"],
    url: { text: "See your credits", example: "credits" },
  },
  {
    name: TEMPLATES.submitted,
    category: "UTILITY",
    body: "Hi {{1}}, your application to {{2}} has been submitted. The confirmation is saved with your application, and your agents will watch for the decision.",
    example: ["Abebe", "University of Toronto"],
    url: { text: "Open application", example: "applications/0d7c2a1e" },
  },
  {
    name: TEMPLATES.weekly,
    category: "UTILITY",
    body: "Hi {{1}}, here is where your applications stand this week: {{2}}. Your next step: {{3}}. Reply *status* for the details.",
    example: ["Abebe", "6 on your shortlist, 1 being written, 1 ready to sign", "sign your University of Toronto application"],
  },
  {
    name: TEMPLATES.matches,
    category: "UTILITY",
    body: "Hi {{1}}, an update on your Ivyward shortlist. Your closest matches are {{2}}. Scholarships you can apply for: {{3}}. The first closing date is {{4}}. Open your shortlist to see what each one asks for.",
    example: ["Abebe", "MSc Public Health at the University of Leeds and MSc Global Health at Karolinska Institutet", "Stipendium Hungaricum (closes 1 February) and SI Global Professionals (closes 24 February)", "15 January 2027"],
    url: { text: "Open my shortlist", example: "shortlist" },
  },
  {
    name: TEMPLATES.essay,
    category: "UTILITY",
    body: "Hi {{1}}, your agents are ready to write your {{2}} essay. They need {{3}} from you first, so that it's about you. Tap Answer here and I'll ask them one at a time.",
    example: ["Abebe", "University of Toronto", "4 short answers"],
    quickReplies: ["Answer here"],
  },
];

// ---- linking by their number (lib/whatsapp-server connectByMessage) ----

// the calling code for the country they're in (from the request), for numbers typed without one
export const DIAL_FOR: Record<string, string> = {
  NG: "234", GH: "233", KE: "254", ZA: "27", EG: "20", ET: "251", UG: "256", TZ: "255", RW: "250", ZM: "260", ZW: "263", MW: "265",
  CM: "237", SN: "221", CI: "225", BJ: "229", TG: "228", SL: "232", GM: "220", BW: "267", NA: "264", MZ: "258", MA: "212", TN: "216",
  DZ: "213", CD: "243", AO: "244", LR: "231", IN: "91", PK: "92", BD: "880", LK: "94", NP: "977", ID: "62", PH: "63", VN: "84",
  MY: "60", TH: "66", KR: "82", TR: "90", IQ: "964", SA: "966", AE: "971", JO: "962", LB: "961", UZ: "998", BR: "55", MX: "52",
  CO: "57", PE: "51", CL: "56", AR: "54", GB: "44", DE: "49", FR: "33", UA: "380", US: "1", CA: "1",
};

// what they typed, as WhatsApp's digits-only international number: "+234 803 123 4567", "00234…", or "0803 123 4567"
// / "803 123 4567" with the calling code of the country they're in. null when it can't be a phone number
export function phoneFrom(typed: string, dial: string | null): string | null {
  const t = typed.trim();
  let d = t.replace(/[^\d]/g, "");
  if (!d) return null;
  if (t.startsWith("+")) {
    // as typed
  } else if (d.startsWith("00")) d = d.slice(2);
  else if (dial && d.startsWith(dial) && d.length >= dial.length + 8) {
    // the calling code without the +
  } else if (dial) {
    const local = d.replace(/^0+/, "");
    if (local.length < 7) return null; // too short to be a mobile number anywhere
    d = dial + local;
  } else return null;
  // Nigeria and others: "+234 0803…" keeps a trunk zero that isn't dialled internationally
  if (dial && d.startsWith(`${dial}0`) && d.length > dial.length + 9) d = dial + d.slice(dial.length + 1);
  return d.length >= 8 && d.length <= 15 && !d.startsWith("0") ? d : null;
}

// the same phone, however each was written ("0803 123 4567" and "2348031234567"): the last nine digits agree
export const sameNumber = (a: string, b: string) => {
  const [x, y] = [a, b].map((t) => t.replace(/\D/g, ""));
  return x.length >= 9 && y.length >= 9 && x.slice(-9) === y.slice(-9);
};

// their email in the message, enough to recognise it and not enough to read it: "ab•••@gmail.com"
export const maskEmail = (email: string) => {
  const [name, host] = email.split("@");
  return host ? `${name.slice(0, 2)}•••@${host}` : "";
};

// repeat: how many times this one message may go, and how many days apart (once when absent). appId: the application
// a sign message is about (the PDF goes in its place while the chat is open)
export type Nudge = { key: string; template: (typeof TEMPLATES)[keyof typeof TEMPLATES]; params: string[]; path: string | null; urgent: boolean; quickReplies?: string[]; repeat?: { times: number; everyDays: number }; appId?: string };

// after an admission (lib/whatsapp-after): the things worth a message, each already chosen and worded
export type AfterNudge = {
  decision?: { appId: string; school: string } | null; // a decision the watch is asking about
  reply?: { appId: string; school: string; date: string; days: number } | null; // an offer's reply date close
  step?: { key: string; city: string; when: string; title: string; late: boolean } | null; // a move step due or late
  fare?: { city: string; price: string; day: string } | null; // a fare drop today
  sponsor?: { contactId: string; name: string } | null; // a sponsor replied
};

const short = (school: string) => school.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();
// template parameters can't hold line breaks, tabs or long runs of spaces
export const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 200);
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const daysTo = (iso: string, today: string) => Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

// before submission (founder's plan, 6 dec 2026: a message for every kind of stop, so the chat can finish the work).
// lib/whatsapp-server loads these for each applicant: what a signed application's form is waiting on, work stopped
// for credits, an application just submitted, and the Sunday summary
export type PreNudge = {
  // a signed application whose form is waiting on them: questions to answer, a bot check, or another step
  form?: { appId: string; school: string; kind: "questions" | "check" | "step"; count?: number; deadline: string | null } | null;
  essay?: { appId: string; school: string; count: number; deadline: string | null } | null; // what the agents need before they write
  credits?: boolean; // agent work stopped until the account has credits
  submitted?: { appId: string; school: string } | null; // submitted in the last few days
  weekly?: { week: string; summary: string; next: string } | null; // Sunday evening, where they are
  best?: ({ campaign: string } & Parameters<typeof bestWhatsApp>[0]) | null; // their best matches, just emailed
};

// the deadline buckets: one message each, at 14, 7, 3 and 1 days out
const bucketOf = (left: number) => (left <= 1 ? "1" : left <= 3 ? "3" : left <= 7 ? "7" : "14");
// open applications a deadline message is about: being written, written, or signed and not yet in
const OPEN = new Set(["preparing", "ready_for_review", "packet_approved"]);

// their two best programmes and scholarships, once per campaign: the same four the email named (lib/best-matches). its
// values are longer than the others', so they're shortened by name in lib/best-rules, not cut here
export function matchesNudge(b: { campaign: string } & Parameters<typeof bestWhatsApp>[0], first: string, today: string, live?: Set<string>): Nudge | null {
  const has = (t: string) => !live || live.has(t);
  const name = clean(first || "there");
  const w = bestWhatsApp(b, today);
  const key = `matches:${b.campaign}`;
  if (!b.setup && w.matches && w.awards && w.first && has(TEMPLATES.matches)) return { key, template: TEMPLATES.matches, params: [name, w.matches, w.awards, w.first], path: "shortlist", urgent: false };
  if (has(TEMPLATES.weekly) && w.summary && w.next) return { key, template: TEMPLATES.weekly, params: [name, w.summary, w.next], path: null, urgent: false };
  return null;
}

// everything worth a message, most pressing first. the sweep sends the first one its rules allow (shouldSend), so
// a message that's been sent as often as it may be gives way to the next
export function rankNudges(i: Pick<TodayInput, "apps" | "appDoc">, pendingAdmission: { id: string; school: string } | null, first: string, today: string, live?: Set<string>, after: AfterNudge = {}, pre: PreNudge = {}): Nudge[] {
  const name = clean(first || "there");
  const has = (t: string) => !live || live.has(t);
  const out: Nudge[] = [];
  // an offer's reply date within three days comes before everything: missing it can lose the place
  if (after.reply && after.reply.days <= 3 && has(TEMPLATES.reply)) out.push({ key: `reply:${after.reply.appId}:${after.reply.days <= 1 ? "1" : "3"}`, template: TEMPLATES.reply, params: [name, clean(short(after.reply.school)), day(after.reply.date)], path: null, urgent: true });
  // deadlines on open applications (and the one missing a document), nearest first
  const open = i.apps
    .filter((a) => OPEN.has(a.status) || a.id === i.appDoc?.appId)
    .filter((a) => a.deadline && daysTo(a.deadline, today) >= 0 && daysTo(a.deadline, today) <= 14)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const deadline = (a: (typeof open)[number]): Nudge => {
    const left = daysTo(a.deadline!, today);
    return { key: `deadline:${a.id}:${bucketOf(left)}`, template: TEMPLATES.deadline, params: [name, clean(short(a.school)), day(a.deadline!)], path: `applications/${a.id}`, urgent: left <= 3 };
  };
  for (const a of open.filter((x) => daysTo(x.deadline!, today) <= 3)) out.push(deadline(a));
  const best = pre.best ? matchesNudge(pre.best, first, today, live) : null;
  if (best) out.push(best);
  // a signed application's form waiting on them: nothing else gets it submitted
  const f = pre.form;
  if (f) {
    const soon = !!f.deadline && daysTo(f.deadline, today) >= 0 && daysTo(f.deadline, today) <= 7;
    const school = clean(short(f.school));
    if (f.kind === "questions" && has(TEMPLATES.questions)) out.push({ key: `questions:${f.appId}`, template: TEMPLATES.questions, params: [name, school, String(Math.max(1, f.count ?? 1))], path: null, urgent: soon, quickReplies: ["questions"], repeat: { times: 3, everyDays: 2 } });
    else if (f.kind === "check" && has(TEMPLATES.check)) out.push({ key: `check:${f.appId}`, template: TEMPLATES.check, params: [name, school], path: `applications/${f.appId}`, urgent: soon, repeat: { times: 3, everyDays: 2 } });
    else if (f.kind === "step" && has(TEMPLATES.step_needed)) out.push({ key: `step-needed:${f.appId}`, template: TEMPLATES.step_needed, params: [name, school], path: `applications/${f.appId}`, urgent: soon, repeat: { times: 2, everyDays: 3 } });
  }
  // written applications to read and sign, nearest deadline first (in the chat as a PDF when it's open)
  const sign = i.apps.filter((a) => a.status === "ready_for_review").sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"))[0];
  if (sign) out.push({ key: `sign:${sign.id}`, template: TEMPLATES.sign, params: [name, clean(short(sign.school))], path: null, urgent: false, repeat: { times: 3, everyDays: 3 }, appId: sign.id });
  // an essay that waits for their answers. it's written without them after a few days, so twice is enough
  const e = pre.essay;
  if (e && has(TEMPLATES.essay)) out.push({ key: `essay:${e.appId}`, template: TEMPLATES.essay, params: [name, clean(short(e.school)), e.count === 1 ? "one short answer" : `${e.count} short answers`], path: null, urgent: !!e.deadline && daysTo(e.deadline, today) >= 0 && daysTo(e.deadline, today) <= 7, quickReplies: ["questions"], repeat: { times: 2, everyDays: 1 } });
  for (const a of open.filter((x) => daysTo(x.deadline!, today) > 3)) out.push(deadline(a));
  if (pre.credits && has(TEMPLATES.credits)) out.push({ key: "credits", template: TEMPLATES.credits, params: [name], path: "credits", urgent: false, repeat: { times: 2, everyDays: 4 } });
  // a move step that's late or due within three days (a visa appointment to book, the deposit, the tuition)
  if (after.step && has(TEMPLATES.step)) out.push({ key: `step:${after.step.key}:${after.step.when}`, template: TEMPLATES.step, params: [name, clean(after.step.city), clean(after.step.when), clean(inSentence(after.step.title))], path: null, urgent: after.step.late });
  if (i.appDoc) out.push({ key: `doc:${i.appDoc.appId}:${i.appDoc.label}`, template: TEMPLATES.doc, params: [name, clean(short(i.appDoc.school)), clean(inSentence(i.appDoc.label))], path: `applications/${i.appDoc.appId}`, urgent: false, repeat: { times: 3, everyDays: 3 } });
  if (pendingAdmission) out.push({ key: `admission:${pendingAdmission.id}`, template: TEMPLATES.admission, params: [name, clean(short(pendingAdmission.school))], path: `applications/${pendingAdmission.id}`, urgent: false });
  if (pre.submitted && has(TEMPLATES.submitted)) out.push({ key: `submitted:${pre.submitted.appId}`, template: TEMPLATES.submitted, params: [name, clean(short(pre.submitted.school))], path: `applications/${pre.submitted.appId}`, urgent: false });
  if (after.reply && has(TEMPLATES.reply)) out.push({ key: `reply:${after.reply.appId}:7`, template: TEMPLATES.reply, params: [name, clean(short(after.reply.school)), day(after.reply.date)], path: null, urgent: false });
  // the decision watch's question, with the answers as taps
  if (after.decision && has(TEMPLATES.decision)) out.push({ key: `decision:${after.decision.appId}`, template: TEMPLATES.decision, params: [name, clean(short(after.decision.school))], path: null, urgent: false, quickReplies: ["admitted", "waitlisted", "rejected", "not_yet"].map((h) => `dec:${after.decision!.appId}:${h}`) });
  if (after.sponsor && has(TEMPLATES.sponsor)) out.push({ key: `sponsor:${after.sponsor.contactId}`, template: TEMPLATES.sponsor, params: [name, clean(after.sponsor.name)], path: null, urgent: false });
  if (after.fare && has(TEMPLATES.fare)) out.push({ key: `fare:${after.fare.day}`, template: TEMPLATES.fare, params: [name, clean(after.fare.city), clean(after.fare.price)], path: null, urgent: false });
  // a shortlist with nothing started from it, once approved by Meta: twice, a week apart (keyed on its count)
  const listed = i.apps.filter((a) => a.status === "shortlisted").length;
  const started = i.apps.some((a) => a.status !== "shortlisted" && a.status !== "researching" && a.status !== "dropped");
  if (listed && !started && live?.has(TEMPLATES.shortlist)) out.push({ key: `shortlist:${listed}`, template: TEMPLATES.shortlist, params: [name, String(listed)], path: null, urgent: false, repeat: { times: 2, everyDays: 7 } });
  // the Sunday summary comes last: anything above says more
  if (pre.weekly && has(TEMPLATES.weekly)) out.push({ key: `weekly:${pre.weekly.week}`, template: TEMPLATES.weekly, params: [name, clean(pre.weekly.summary), clean(pre.weekly.next)], path: null, urgent: false });
  return out;
}

// the one thing worth a message, most pressing first
export function pickNudge(i: Pick<TodayInput, "apps" | "appDoc">, pendingAdmission: { id: string; school: string } | null, first: string, today: string, live?: Set<string>, after: AfterNudge = {}, pre: PreNudge = {}): Nudge | null {
  return rankNudges(i, pendingAdmission, first, today, live, after, pre)[0] ?? null;
}

// the Sunday summary's two lines: where their applications stand, by step, and their one next step
export function weeklySummary(apps: { status: string }[], next: string | null): { summary: string; next: string } | null {
  const n = (s: string) => apps.filter((a) => a.status === s).length;
  const parts = [
    [n("shortlisted"), "on your shortlist"],
    [n("preparing"), "being written"],
    [n("ready_for_review"), "ready to sign"],
    [n("packet_approved"), "signed and going in"],
    [apps.filter((a) => ["submitted", "under_review", "interview"].includes(a.status)).length, "submitted"],
  ]
    .filter(([c]) => (c as number) > 0)
    .map(([c, w]) => `${c} ${w}`);
  if (!parts.length || !next) return null;
  return { summary: parts.join(", "), next: next.charAt(0).toLowerCase() + next.slice(1) };
}

// a follow-up while their 24-hour window is open (founder, 29 nov 2026: everyone who signed up lately gets one
// message to carry on). free-form, so it can be sent only within 24 hours of their last message; it names the one
// next step the dashboard shows them (lib/today), and says how to do it from the chat where the chat can.
export function followupText(task: Task, first: string, site = "https://tryivyward.com"): { key: string; body: string } {
  const step = task.title.charAt(0).toLowerCase() + task.title.slice(1);
  const kind = task.id.split(":")[0];
  const minutes = task.minutes <= 1 ? "about a minute" : `about ${task.minutes} minutes`;
  const how =
    kind === "cv"
      ? `Send it here as a PDF, a Word file or a photo, with the caption *CV*. It takes ${minutes}. No CV? Reply *no cv* and I'll ask you a few questions instead.`
      : kind === "transcript"
        ? `Send it here as a PDF or a photo, with the caption *transcript*. It takes ${minutes}.`
        : kind === "sharpen" || kind === "basics" || kind === "chapter"
          ? /^one /i.test(task.title)
            ? "Reply *questions* and I'll ask it here. It's one tap."
            : "Reply *questions* and I'll ask them here, one tap each."
          : `It takes ${minutes}: ${site}${task.href}\nNot signed in on this phone? Reply *link*.`;
  const hello = first ? `Hi ${clean(first)}` : "Hi";
  return { key: `followup:${task.id}`, body: `${hello}, it's Ivyward. Your next step: ${step}.\n\n${task.why}\n\n${how}\n\nReply STOP to stop these messages.` };
}

// the written application, offered in the chat to read and sign (lib/whatsapp-sign). the button body is at most
// 1024 characters, and the attestation (lib/attest) is said in full in the PDF; here, its gist.
export function signOfferText(o: { school: string; program: string; pieces: number; words: number; deadline: string | null; daysLeft: number | null }): string {
  const due = o.deadline ? `\nDeadline: ${o.deadline}${o.daysLeft != null && o.daysLeft >= 0 ? ` (${o.daysLeft === 0 ? "today" : `${o.daysLeft} day${o.daysLeft === 1 ? "" : "s"} left`})` : ""}.` : "";
  return (
    `Your ${clean(o.school)} application is written and fact-checked: ${o.pieces} piece${o.pieces === 1 ? "" : "s"}, ${o.words.toLocaleString("en")} words, in the PDF above.${due}\n\n` +
    `Read it first. *Sign* means it says what you want to say, every fact in it is true, you know AI helped write it and you've checked this school's rule on that, and the agents may create your account on the school's application form, fill it in and submit it.\n\n` +
    `Something to change? Tap *Change something* and tell me.`
  );
}

// "sign" typed instead of tapped
export const isSignWord = (t: string) => /^\s*(sign|sign it|i sign|approve|approved)\s*[.!]?\s*$/i.test(t);

// open for a free-form message: within 24 hours of their last message, with a margin for the send itself
export const inWindow = (lastInboundAt: string | null, now: Date, marginMs = 20 * 60_000) =>
  !!lastInboundAt && now.getTime() - Date.parse(lastInboundAt) < 86_400_000 - marginMs;

const DAY = 86_400_000;
export type Contact = { status: string; phone: string | null; last_sent_at: string | null; last_sent_key: string | null };

// whether to send it now (founder's plan, 6 dec 2026): they turned WhatsApp on and linked their number; this message
// hasn't gone as often as it may (once, unless it repeats), and not within its days; nothing from us in the last 20
// hours (one message we start a day); they aren't using Ivyward right now (the last 3 hours); daytime where they are.
// history: how often this message (its key) went before, and when last; without it, the contact's last message
export function shouldSend(c: Contact, n: Nudge, o: { lastActiveAt: string | null; now: Date; localHour: number; history?: { count: number; lastAt: string | null } }): { ok: boolean; why: string } {
  if (c.status !== "active" || !c.phone) return { ok: false, why: "not on" };
  const h = o.history ?? (c.last_sent_key === n.key ? { count: 1, lastAt: c.last_sent_at } : { count: 0, lastAt: null });
  if (h.count >= (n.repeat?.times ?? 1)) return { ok: false, why: "already sent this" };
  if (h.count && h.lastAt && o.now.getTime() - Date.parse(h.lastAt) < (n.repeat?.everyDays ?? 1) * DAY) return { ok: false, why: "sent this recently" };
  if (c.last_sent_at && o.now.getTime() - Date.parse(c.last_sent_at) < 20 * 3600_000) return { ok: false, why: "sent recently" };
  if (o.lastActiveAt && o.now.getTime() - Date.parse(o.lastActiveAt) < 3 * 3600_000) return { ok: false, why: "active on Ivyward" };
  if (o.localHour < 9 || o.localHour >= 20) return { ok: false, why: "night where they are" };
  return { ok: true, why: "" };
}

// linking: they send their code from their own WhatsApp, so the number is theirs and they asked for messages
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
// the code is a key to the account (whoever sends it can read and sign here), so it is long, random and works once
const secure = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
export function newCode(rand: () => number = secure): string {
  return `IVY-${Array.from({ length: 8 }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join("")}`;
}
// eight characters, or the five that codes had until 22 dec 2026
export const codeIn = (text: string): string | null => {
  const m = text.toUpperCase().match(/\bIVY[\s-]?([A-HJ-NP-Z2-9]{8}|[A-HJ-NP-Z2-9]{5})\b/);
  return m ? `IVY-${m[1]}` : null;
};
const isShort = (code: string) => code.length < 12;
// what a code someone sent does. the old short codes never changed and could be guessed, so they only finish a link that
// is still waiting; an account already on a number moves only with a new code from Settings
export function codeUse(c: { code: string; status: string; phone: string | null } | null, from: string): "link" | "same" | "refuse" {
  if (!c) return "refuse";
  if (c.phone === from) return c.status === "active" ? "same" : "link";
  if (c.phone && isShort(c.code)) return "refuse";
  return "link";
}
export const linkUrl = (code: string) => `https://wa.me/${IVYWARD_WHATSAPP}?text=${encodeURIComponent(`Hi Ivyward, my code is ${code}`)}`;
export const isStop = (t: string) => /^\s*(stop|unsubscribe|cancel|end|quit|stop all)\s*[.!]?\s*$/i.test(t);
export const isStart = (t: string) => /^\s*(start|unstop|resume)\s*[.!]?\s*$/i.test(t);
// shown in settings: the last digits only
export const masked = (phone: string) => `+${phone.slice(0, 3)} ••• ${phone.slice(-4)}`;
