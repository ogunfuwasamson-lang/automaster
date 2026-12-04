import type { Task, TodayInput } from "@/lib/today";
import { inSentence } from "@/lib/doc-checklist";

// WhatsApp updates, the cheaper option (founder, 26 nov 2026): one message only when something needs the applicant
// and they haven't been on Ivyward lately; at most one a week, or every two days when a deadline is close. each kind
// of message is one of the utility templates approved in WhatsApp Manager (names below). pure, so it's tested.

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
} as const;

// templates Ivyward submits to Meta itself (agents/whatsapp "templates"): what each says, with an example for review.
// a template is used only once Meta has approved it (lib/whatsapp approvedTemplates)
export type TemplateDef = { name: string; category: "UTILITY"; body: string; example: string[]; quickReplies?: string[] };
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

// their email in the message, enough to recognise it and not enough to read it: "ab•••@gmail.com"
export const maskEmail = (email: string) => {
  const [name, host] = email.split("@");
  return host ? `${name.slice(0, 2)}•••@${host}` : "";
};

export type Nudge = { key: string; template: (typeof TEMPLATES)[keyof typeof TEMPLATES]; params: string[]; path: string | null; urgent: boolean; quickReplies?: string[] };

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

// the one thing worth a message, most pressing first: a close deadline on something waiting for them, an application
// to sign, a document a school needs, an admission to confirm
export function pickNudge(i: Pick<TodayInput, "apps" | "appDoc">, pendingAdmission: { id: string; school: string } | null, first: string, today: string, live?: Set<string>, after: AfterNudge = {}): Nudge | null {
  const name = clean(first || "there");
  const has = (t: string) => !live || live.has(t);
  // an offer's reply date within three days comes before everything: missing it can lose the place
  if (after.reply && after.reply.days <= 3 && has(TEMPLATES.reply)) return { key: `reply:${after.reply.appId}:${after.reply.days <= 1 ? "1" : "3"}`, template: TEMPLATES.reply, params: [name, clean(short(after.reply.school)), day(after.reply.date)], path: null, urgent: true };
  const waiting = i.apps.filter((a) => a.status === "ready_for_review" || a.id === i.appDoc?.appId);
  const close = waiting
    .filter((a) => a.deadline && daysTo(a.deadline, today) >= 0 && daysTo(a.deadline, today) <= 7)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  if (close) {
    const left = daysTo(close.deadline!, today);
    const bucket = left <= 1 ? "1" : left <= 3 ? "3" : "7";
    return { key: `deadline:${close.id}:${bucket}`, template: TEMPLATES.deadline, params: [name, clean(short(close.school)), day(close.deadline!)], path: `applications/${close.id}`, urgent: left <= 3 };
  }
  const sign = i.apps.filter((a) => a.status === "ready_for_review").sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"))[0];
  if (sign) return { key: `sign:${sign.id}`, template: TEMPLATES.sign, params: [name, clean(short(sign.school))], path: null, urgent: false };
  // a move step that's late or due within three days (a visa appointment to book, the deposit, the tuition)
  if (after.step && has(TEMPLATES.step)) return { key: `step:${after.step.key}:${after.step.when}`, template: TEMPLATES.step, params: [name, clean(after.step.city), clean(after.step.when), clean(inSentence(after.step.title))], path: null, urgent: after.step.late };
  if (i.appDoc) return { key: `doc:${i.appDoc.appId}:${i.appDoc.label}`, template: TEMPLATES.doc, params: [name, clean(short(i.appDoc.school)), clean(inSentence(i.appDoc.label))], path: `applications/${i.appDoc.appId}`, urgent: false };
  if (pendingAdmission) return { key: `admission:${pendingAdmission.id}`, template: TEMPLATES.admission, params: [name, clean(short(pendingAdmission.school))], path: `applications/${pendingAdmission.id}`, urgent: false };
  if (after.reply && has(TEMPLATES.reply)) return { key: `reply:${after.reply.appId}:7`, template: TEMPLATES.reply, params: [name, clean(short(after.reply.school)), day(after.reply.date)], path: null, urgent: false };
  // the decision watch's question, with the answers as taps
  if (after.decision && has(TEMPLATES.decision)) return { key: `decision:${after.decision.appId}`, template: TEMPLATES.decision, params: [name, clean(short(after.decision.school))], path: null, urgent: false, quickReplies: ["admitted", "waitlisted", "rejected", "not_yet"].map((h) => `dec:${after.decision!.appId}:${h}`) };
  if (after.sponsor && has(TEMPLATES.sponsor)) return { key: `sponsor:${after.sponsor.contactId}`, template: TEMPLATES.sponsor, params: [name, clean(after.sponsor.name)], path: null, urgent: false };
  if (after.fare && has(TEMPLATES.fare)) return { key: `fare:${after.fare.day}`, template: TEMPLATES.fare, params: [name, clean(after.fare.city), clean(after.fare.price)], path: null, urgent: false };
  // a shortlist they haven't looked at, once it's approved by Meta: one message per shortlist (keyed on its count)
  const listed = i.apps.filter((a) => a.status === "shortlisted").length;
  if (listed && live?.has(TEMPLATES.shortlist)) return { key: `shortlist:${listed}`, template: TEMPLATES.shortlist, params: [name, String(listed)], path: null, urgent: false };
  return null;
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
    `Read it first. *Sign* means it's your own work, every fact in it is true, and the agents may create your account on the school's application form, fill it in and submit it.\n\n` +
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

// whether to send it now: they turned WhatsApp on and linked their number; it isn't the item we last sent; a week
// since the last message (two days when the deadline is close); they haven't opened Ivyward in two days; and it's
// daytime where they are
export function shouldSend(c: Contact, n: Nudge, o: { lastActiveAt: string | null; now: Date; localHour: number }): { ok: boolean; why: string } {
  if (c.status !== "active" || !c.phone) return { ok: false, why: "not on" };
  if (c.last_sent_key === n.key) return { ok: false, why: "already sent this" };
  const gap = n.urgent ? 2 * DAY : 7 * DAY;
  if (c.last_sent_at && o.now.getTime() - Date.parse(c.last_sent_at) < gap) return { ok: false, why: "sent recently" };
  if (o.lastActiveAt && o.now.getTime() - Date.parse(o.lastActiveAt) < 2 * DAY) return { ok: false, why: "active on Ivyward" };
  if (o.localHour < 9 || o.localHour >= 20) return { ok: false, why: "night where they are" };
  return { ok: true, why: "" };
}

// linking: they send their code from their own WhatsApp, so the number is theirs and they asked for messages
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
export function newCode(rand: () => number = Math.random): string {
  return `IVY-${Array.from({ length: 5 }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join("")}`;
}
export const codeIn = (text: string): string | null => {
  const m = text.toUpperCase().match(/\bIVY[\s-]?([A-HJ-NP-Z2-9]{5})\b/);
  return m ? `IVY-${m[1]}` : null;
};
export const linkUrl = (code: string) => `https://wa.me/${IVYWARD_WHATSAPP}?text=${encodeURIComponent(`Hi Ivyward, my code is ${code}`)}`;
export const isStop = (t: string) => /^\s*(stop|unsubscribe|cancel|end|quit|stop all)\s*[.!]?\s*$/i.test(t);
export const isStart = (t: string) => /^\s*(start|unstop|resume)\s*[.!]?\s*$/i.test(t);
// shown in settings: the last digits only
export const masked = (phone: string) => `+${phone.slice(0, 3)} ••• ${phone.slice(-4)}`;
