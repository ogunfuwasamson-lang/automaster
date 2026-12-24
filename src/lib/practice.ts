import "server-only";
import { randomUUID } from "node:crypto";
import * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { logEvent } from "@/lib/events";
import { getProfile } from "@/lib/profile-store";
import { LEVEL_LABEL, levelOf } from "@/lib/profile";
import { safeFactSheet } from "@/agents/writer";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";

// mock interviews (proactive idea, 4 dec 2026): the visa interview (above all the US F-1, decided in a few minutes
// at the window) and a school's admission interview. Ivyward AI plays the interviewer one question at a time, and
// after each answer a coach says what worked and what to strengthen, honestly. never scripts lies: the coach only
// helps the applicant say true things clearly.

export type PracticeKind = "visa" | "school";
export const QUESTIONS_PER_SESSION = 7;

const Turn = z.object({
  feedback_good: z.string(),
  feedback_improve: z.string(),
  feedback_risk: z.string(),
  next_question: z.string(),
  done: z.boolean(),
  summary: z.string(),
});

const VISA_COACH = `you run a mock student visa interview, playing a consular officer, and coach the applicant after each answer.
as the officer: realistic, brief, polite but brisk; one question at a time, the kind officers ask (why this programme and school, why this country, who pays and how much, what you'll do after graduating, ties that bring you home, your studies and work so far, any family abroad). follow up on vague answers.
as the coach (after each answer): feedback_good: what worked, in a sentence; feedback_improve: the one thing to say more clearly or concisely, in a sentence; feedback_risk: anything an officer could read as a reason to refuse (for a US F-1: weak ties or plans to stay, unclear funding, a memorised speech), or "".
never suggest saying anything untrue. if their facts don't support a strong answer, say what true facts would help (a job offer letter at home, a sponsor's bank statement).
after ${QUESTIONS_PER_SESSION} questions set done true and write summary: three short points, strongest first, and what to prepare before the real interview. until then done false and summary "".`;

const SCHOOL_COACH = `you run a mock admissions interview for one programme, playing the interviewer, and coach the applicant after each answer.
as the interviewer: warm and professional; one question at a time (tell me about yourself, why this programme, why now, a challenge you overcame, a team or leadership story, your career goals, a question for us). follow up on answers that stay general.
as the coach (after each answer): feedback_good: what worked; feedback_improve: one concrete improvement (a specific story or number from their profile they could use); feedback_risk: "" unless something would worry an admissions panel.
never suggest saying anything untrue.
after ${QUESTIONS_PER_SESSION} questions set done true and write summary: three short points and two stories from their profile worth preparing. until then done false and summary "".`;

// "again": the questions they want another go at. A round of only those, as many as there are
export const roundOf = (again?: string[]) => (again?.length ? Math.min(again.length, QUESTIONS_PER_SESSION) : QUESTIONS_PER_SESSION);
export const roundNote = (again: string[] | undefined, asked: number) => {
  const most = roundOf(again);
  return [
    again?.length ? `this is a short round of ${most}: they want another go at these questions, so ask only these, in this order, one at a time and nothing else:\n${again.slice(0, most).map((q, i) => `${i + 1}. ${q}`).join("\n")}` : "",
    asked >= most ? "that was the last question: set done true and write the summary." : "",
  ].filter(Boolean).join("\n");
};

export async function practiceTurn(userId: string, o: { sessionId?: string | null; kind: PracticeKind; applicationId?: string | null; answer?: string | null; again?: string[] }) {
  const db = admin();
  const sessionId = o.sessionId ?? randomUUID();
  const { data: turns } = await db.from("practice_turns").select("role, content").eq("user_id", userId).eq("session_id", sessionId).order("created_at").limit(40);
  const history = turns ?? [];
  const asked = history.filter((t) => t.role === "interviewer").length;
  if (o.answer?.trim()) await db.from("practice_turns").insert({ user_id: userId, session_id: sessionId, kind: o.kind, application_id: o.applicationId ?? null, role: "applicant", content: o.answer.trim().slice(0, 4000) });

  let context = "";
  if (o.applicationId) {
    const { data: app } = await db.from("applications").select("programs(name, degree, schools(name, country))").eq("id", o.applicationId).eq("user_id", userId).maybeSingle();
    const p = app?.programs as unknown as { name: string; degree: string; schools: { name: string; country: string | null } } | null;
    if (p) {
      const dest = destinationFor(p.schools.country);
      context = o.kind === "visa" ? `visa: ${visaSteps(p.schools.country).name} (${dest.name}); programme: ${p.name} (${p.degree}) at ${p.schools.name}` : `programme: ${p.name} (${p.degree}) at ${p.schools.name}`;
    }
  }
  const profile = await getProfile(userId);
  const transcript = [...history, ...(o.answer?.trim() ? [{ role: "applicant", content: o.answer.trim() }] : [])].map((t) => `${t.role === "interviewer" ? "interviewer" : "applicant"}: ${t.content}`).join("\n");
  const { output } = await runStructured({
    userId,
    agent: "practice",
    tier: "chat",
    promptVersion: `practice-${o.kind}-v1`,
    system: o.kind === "visa" ? VISA_COACH : SCHOOL_COACH,
    cachePrefix: `the applicant (${LEVEL_LABEL[levelOf(profile)]}), from their profile:\n${JSON.stringify(await safeFactSheet(userId, profile))}`,
    prompt: `${context || "(no programme given)"}\nquestions asked so far: ${asked}\n${roundNote(o.again, asked)}\n\n${transcript || "(the interview is starting: greet them in a sentence and ask the first question; feedback fields empty)"}`,
    schema: Turn,
    maxTokens: 1500,
  });
  const feedback = o.answer?.trim() ? { good: output.feedback_good, improve: output.feedback_improve, risk: output.feedback_risk } : null;
  const done = output.done || asked >= roundOf(o.again);
  if (!done && output.next_question) await db.from("practice_turns").insert({ user_id: userId, session_id: sessionId, kind: o.kind, application_id: o.applicationId ?? null, role: "interviewer", content: output.next_question.slice(0, 1000), feedback });
  else if (feedback) await db.from("practice_turns").insert({ user_id: userId, session_id: sessionId, kind: o.kind, application_id: o.applicationId ?? null, role: "interviewer", content: "(end of the interview)", feedback });
  if (done) {
    await logEvent({ userId, actor: "agent:practice", action: "practice.finished", applicationId: o.applicationId ?? null, context: { kind: o.kind, questions: asked } }).catch(() => "");
    if (o.kind === "visa" && o.applicationId) await logEvent({ userId, actor: "agent:practice", action: "journey.step", applicationId: o.applicationId, context: { key: `${o.applicationId}:visa.practice`, done: true, auto: true } }).catch(() => "");
  }
  return { sessionId, question: done ? null : output.next_question, feedback, done, summary: done ? output.summary : null, asked: done ? asked : asked + 1 };
}
