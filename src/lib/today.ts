import { inSentence } from "@/lib/doc-checklist";
import { answering } from "@/lib/essay-questions";

// "today's task": the one small thing that moves an applicant closest to their first submission, and the path
// there as steps. the dashboard leads with it and the morning email names it. pure, so both agree.

export interface TodayInput {
  apps: { id: string; school: string; status: string; deadline: string | null }[];
  hasCv: boolean;
  hasTranscript: boolean;
  basicsMissing: number; // required form details still blank (email, phone, date of birth)
  gmail: boolean;
  story: { open: number } | null; // the "Your story" chapter: questions left
  nextChapter: { id: string; title: string; open: number } | null; // the next quick chapter with questions left
  sharpenOpen?: number; // "sharpen your matches" questions left (lib/sharpen)
  // the application being prepared with the nearest deadline that's still missing documents (lib/doc-checklist)
  appDoc?: { appId: string; school: string; deadline: string | null; label: string; missing: number; row?: string } | null;
  essay?: { appId: string; school: string; count: number; deadline: string | null } | null; // an essay that waits for their answers (lib/essay-ask)
}

export interface Task {
  id: string;
  title: string;
  why: string;
  minutes: number;
  href: string;
  cta: string;
  // a second way to do it, shown as a link under the reason (the CV step: no CV, answer questions instead)
  alt?: { href: string; label: string };
}

export interface Journey {
  steps: { id: string; label: string; done: boolean }[];
  done: number;
  next: string | null;
}

const PREPARING = ["preparing", "ready_for_review", "packet_approved", "submitted", "under_review", "interview", "waitlisted", "admitted", "accepted", "declined", "rejected"];
const READY = PREPARING.slice(1);
const SIGNED = PREPARING.slice(2);
const SENT = PREPARING.slice(3);
const short = (school: string) => school.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();

export function journey(i: TodayInput): Journey {
  const any = (sts: string[]) => i.apps.some((a) => sts.includes(a.status));
  const steps = [
    { id: "shortlist", label: "Shortlist", done: i.apps.length > 0 },
    { id: "cv", label: "CV", done: i.hasCv },
    { id: "basics", label: "Form basics", done: i.basicsMissing === 0 },
    { id: "transcript", label: "Transcript", done: i.hasTranscript },
    { id: "prepared", label: "First application written", done: any(READY) },
    { id: "signed", label: "Signed", done: any(SIGNED) },
    { id: "submitted", label: "Submitted", done: any(SENT) },
  ];
  return { steps, done: steps.filter((s) => s.done).length, next: steps.find((s) => !s.done)?.label ?? null };
}

const byDeadline = (a: { deadline: string | null }, b: { deadline: string | null }) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999");

// what "no CV" says to Ivyward AI (web chat and WhatsApp): it asks for the record a CV would have given, and the
// answers fill the profile the agents write from (agents/curator)
export const NO_CV_PROMPT = "I don't have a CV yet. Ask me, one question at a time, what you need instead: my studies and results, any work, volunteering or projects, and my skills.";

export function todaysTask(i: TodayInput, today = new Date().toISOString().slice(0, 10)): Task | null {
  // an application waiting for their signature beats everything: it's the step before a submission. not one whose
  // deadline has passed: signing it does nothing, and sorted by date it hid the ones still open (22 dec 2026)
  const toSign = i.apps.filter((a) => a.status === "ready_for_review" && !(a.deadline && a.deadline < today)).sort(byDeadline)[0];
  if (toSign)
    return { id: `sign:${toSign.id}`, title: `Read and sign your ${short(toSign.school)} application`, why: "It's written and fact-checked. Once you sign, the agents fill in the form and submit it.", minutes: 10, href: `/applications/${toSign.id}`, cta: "Read it" };
  if (!i.hasCv)
    return {
      id: "cv",
      title: "Upload your CV",
      why: "Your agents score your fit on every programme from it, find scholarships you qualify for, and fill most of your forms. No CV? A photo of your certificate or transcript works too.",
      minutes: 1,
      href: "/documents",
      cta: "Upload CV",
      // founder, 30 nov 2026: 104 of 147 new accounts never uploaded anything; many applicants have no CV yet
      alt: { href: `/dashboard?chat=open&say=${encodeURIComponent(NO_CV_PROMPT)}`, label: "No CV? Answer a few questions instead" },
    };
  // an essay waits for what only they can say. nothing is written until they answer, or a few days have passed
  if (i.essay) {
    const q = i.essay, one = q.count === 1;
    return { id: `ask:${q.appId}`, title: `Answer ${one ? "one question" : `${q.count} questions`} for your ${short(q.school)} essay`, why: "Your agents write it from your answers, so it's about you. A few lines for each is enough.", minutes: answering(q.count), href: `/applications/${q.appId}#questions`, cta: one ? "Answer it" : "Answer them" };
  }
  const preparing = i.apps.some((a) => PREPARING.includes(a.status));
  // the facts that decide which programmes and scholarships fit, before anything for the forms
  if (i.sharpenOpen && i.sharpenOpen > 0)
    return { id: "sharpen", title: i.sharpenOpen > 1 ? `Answer ${i.sharpenOpen} quick questions that sharpen your matches` : "One quick question that sharpens your matches", why: "Funding, budget, English and tests decide which programmes and scholarships really fit. Each answer re-ranks your list.", minutes: 1, href: "/dashboard#sharpen", cta: "Answer" };
  // a document a school needs before the agents can submit: named, with the school
  if (i.appDoc) {
    const d = i.appDoc;
    // letters come from people, and they take weeks: nothing to photograph (lib/referees)
    if (d.row === "references") return { id: `doc:${d.appId}`, title: `Name the people who can write your ${short(d.school)} ${/^1\b/.test(d.label) ? "reference" : "references"}`, why: "Letters take weeks, so ask early. Your agents write the emails, and you read each one before it goes.", minutes: 2, href: `/applications/${d.appId}#references`, cta: "Add them" };
    const what = inSentence(d.label);
    return { id: `doc:${d.appId}`, title: `Add your ${what} for ${short(d.school)}`, why: `Your agents can't submit without it${d.missing > 1 ? `, and ${d.missing - 1} more after it` : ""}. A photo from your phone works.`, minutes: 2, href: `/applications/${d.appId}#documents`, cta: "Add it" };
  }
  if (i.basicsMissing > 0)
    return { id: "basics", title: "Add the basics every form asks for", why: "Your phone and date of birth come first on every application form. Saved once, the agents never stop to ask.", minutes: 1, href: "/profile/chapters/basics", cta: "Add them" };
  if (!i.hasTranscript)
    return { id: "transcript", title: "Add your transcript", why: "Almost every application asks for it, and the agents read your grades and courses from it.", minutes: 2, href: "/documents", cta: "Upload transcript" };
  // essays are being written: a real story makes them yours
  if (preparing && i.story && i.story.open > 0)
    return { id: "story", title: "Tell Ivyward AI one story for your essays", why: "One moment you're proud of, in your own words. Your essays are drafted from stories like it.", minutes: 5, href: `/dashboard?chat=open&say=${encodeURIComponent("Let's do my profile chapter: Your story")}`, cta: "Start talking" };
  if (preparing && !i.gmail)
    return { id: "gmail", title: "Connect Gmail", why: "Application forms email a code while the agents create your accounts. Connected, they read it and carry on.", minutes: 1, href: "/settings", cta: "Connect Gmail" };
  if (i.nextChapter && i.nextChapter.open > 0) {
    const n = Math.min(5, i.nextChapter.open);
    return { id: `chapter:${i.nextChapter.id}`, title: `Answer ${n} quick question${n > 1 ? "s" : ""}: ${i.nextChapter.title.toLowerCase()}`, why: "Answered once, used on every form. Taps, mostly.", minutes: Math.max(1, Math.round(n * 0.4)), href: `/profile/chapters/${i.nextChapter.id}`, cta: "Answer them" };
  }
  if (i.story && i.story.open > 0)
    return { id: "story", title: "Tell Ivyward AI one story for your essays", why: "One moment you're proud of, in your own words. Your essays are drafted from stories like it.", minutes: 5, href: `/dashboard?chat=open&say=${encodeURIComponent("Let's do my profile chapter: Your story")}`, cta: "Start talking" };
  return null;
}
