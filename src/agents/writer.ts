import "server-only";
import { essayLock } from "@/lib/signed";
import { detailFor, detailsBrief, isSensitiveDetail, type PortalDetails } from "@/lib/portal-fields";
import { knownPrompts, learnPrompts } from "@/lib/school-memory";
import { isScholarship } from "@/lib/scholarship-kind";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { research } from "@/lib/research";
import { getProfile } from "@/lib/profile-store";
import { sortWork, levelOf, LEVEL_LABEL, type Profile } from "@/lib/profile";
import { levelGuide, defaultEssay } from "@/lib/levels";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { wayIn } from "@/lib/fee-waiver";
import { countOf } from "@/lib/referees";
import { askForMissingDocs } from "@/lib/doc-data";
import { markReadyForReview } from "@/lib/review-ready";
import { NOT_AN_ESSAY, withinLimit, clichesIn, CLICHES, disputedFigures, maskDisputed, placeholdersIn } from "@/lib/writing";
import { afterCheck, cutSentences, essayKey, promptSaying, questionsFor, waitsFor, type From } from "@/lib/essay-questions";
import { answeredSince, askedBefore, askForEssays, dropHeld, dropStarters, holdDraft, openAsks, ownAnswers, tellOfLines } from "@/lib/essay-ask";
import { closedNow, sayClosed } from "@/lib/deadline-check";

// strategist -> a few questions to the applicant -> writer -> red team -> (writer -> red team)* -> ready for the user.
// hard rule across all three: nothing goes into a draft that isn't in the applicant's profile, or in what they answered.
// the draft is a starting point; the applicant edits it and approves the final in their own words.
// what to ask, how long an essay waits, and what a check means: lib/essay-questions

const today = () => new Date().toISOString().slice(0, 10);

// everything a writer may draw on. funding details and admin notes stay out.
export function factSheet(p: Profile) {
  return {
    applying_for: LEVEL_LABEL[levelOf(p)],
    name: p.identity.full_name,
    citizenship: p.identity.citizenship,
    lives_in: [p.identity.city, p.identity.country_of_residence].filter(Boolean).join(", "),
    education: p.education,
    work: sortWork(p.work),
    tests: p.tests,
    goals: p.goals,
    stories: p.stories,
    awards_and_other: p.notes,
    skills: p.skills.slice(0, 25),
    // answers to portal questions about background (race, religion, disability...) are for forms, not essays
    confirmed_facts: p.confirmed_facts.filter((f) => { const k = detailFor(f.topic); return !k || !isSensitiveDetail(k); }),
  };
}

async function disputedTopics(userId: string): Promise<string[]> {
  return (await disputed(userId)).titles;
}

// unsettled conflicts: their topics, and the actual figures to mask out of the fact sheet
export async function disputed(userId: string): Promise<{ titles: string[]; figures: string[] }> {
  const { data } = await admin().from("approvals").select("title, payload").eq("user_id", userId).eq("kind", "fact_confirm").eq("status", "pending");
  const titles = (data ?? []).map((d) => d.title as string);
  const options = (data ?? []).flatMap((d) => ((d.payload as { options?: string[] }).options ?? []));
  return { titles, figures: disputedFigures(options) };
}

// the fact sheet an agent may write from: disputed figures already removed
export async function safeFactSheet(userId: string, p: Profile) {
  const [{ figures }, { data: prof }, said] = await Promise.all([disputed(userId), admin().from("profiles").select("portal_details").eq("id", userId).maybeSingle(), ownAnswers(userId).catch(() => [])]);
  // hobbies, activities, awards they filled in under their profile details (never background or contact details)
  const activities = detailsBrief(prof?.portal_details as PortalDetails | null, "activities");
  // what they answered before an essay was written, in their own words (the longer ones are among their stories already)
  const told = said.filter((x) => !p.stories.some((s) => s.summary === x.answer)).map((x) => ({ we_asked: x.question, they_said: x.answer }));
  return maskDisputed({ ...factSheet(p), ...(activities ? { activities_and_interests: activities } : {}), ...(told.length ? { their_own_answers: told } : {}) }, figures);
}

async function loadApp(userId: string, applicationId: string) {
  const { data, error } = await admin()
    .from("applications")
    .select("id, angle, fit_reasoning, target_deadline, programs(id, name, degree, url, schools(id, name, country))")
    .eq("id", applicationId)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error("application not found");
  const p = data.programs as unknown as { id: string; name: string; degree: string; url: string | null; schools: { id: string; name: string; country: string | null } };
  return { app: data, program: p, school: p.schools };
}

// ---------------------------------------------------------------------------
// strategist: find what the program asks for, and decide how to position the applicant
// ---------------------------------------------------------------------------
// the school's own question comes first, as a search of its own: looked for together with everything else it was often
// missed, and the essay answered a question the school never asked
const QUESTION_SYSTEM = `you find what one application asks its applicants to write: every essay, statement, short answer and scholarship essay, each with its question and its word or character limit.
look in this order, and stop when you have it: the program's own how-to-apply page; the school's page of essay questions; the instructions for its application form. official pages only: never an essay-advice site, a forum, or another school's page.
copy each question word for word, with its limit, the intake the page says it's for, and the page's address. when the page shows only an earlier intake's questions, give those and say which year they're for. when no official page shows any, say that plainly: never guess what it might ask.
for a bachelor's, name the application system (Common App, UCAS...) and the essay it asks for, then any the school adds.
also note, if you see them on those pages: how many references and from whom, the format of the CV, a portfolio or writing sample, whether a proposal or contact with faculty is expected first.`;

const STRATEGIST_SYSTEM = `you are the strategist on an application platform for bachelor's, master's and PhD applicants (any field, any country).
for one program and one applicant you work out the positioning: the one clear story that makes this applicant make sense for this program. specific reasons this program (courses, research groups, faculty, centres, clinics, labs, partnerships) with where you found them. which of the applicant's own stories to use. the weak spots an admissions reader will notice (gaps, field switch, grades, missing tests) and how to address them honestly. what to avoid.
for a PhD, also name the faculty whose research fits the applicant (who to contact, why).
what the application asks them to write has been looked up already: don't search for it again.
never invent anything about the applicant. work only from the facts given.`;

export const Plan = z.object({
  essays: z.array(
    z.object({
      kind: z.enum(["statement_of_purpose", "personal_statement", "short_answer", "scholarship_essay", "diversity_statement", "research_proposal", "video_or_interview", "other"]),
      title: z.string(),
      prompt: z.string(),
      word_limit: z.string(), // digits, or "" if none
      required: z.enum(["yes", "no"]),
      // whether the school asks exactly this, this year: an official page for this intake, an earlier one's, or no page at all
      from: z.enum(["this_year", "last_year", "none"]),
    }),
  ),
  // "no" only when an official page lists what to send and there's nothing to write in it (lib/no-essays)
  asks_for_writing: z.enum(["yes", "no", "unknown"]),
  // what to ask the applicant before anything is written (lib/essay-questions picks the ones worth sending)
  questions: z.array(z.object({ essay: z.string(), ask: z.string() })),
  other_requirements: z.array(z.string()), // cv format, references count, portfolio, writing sample...
  references_needed: z.string(), // digits: how many recommendation letters/referees the application asks for; "0" when a page says none, "" when no page says
  brief: z.object({
    narrative: z.string(),
    angle: z.string(),
    why_this_program: z.array(z.string()),
    stories_to_use: z.array(z.string()),
    weaknesses_to_address: z.array(z.string()),
    people_to_contact: z.array(z.string()), // phd: potential supervisors with why; others: [] unless useful
    avoid: z.array(z.string()),
    tone: z.string(),
  }),
});

function briefToText(b: z.infer<typeof Plan>["brief"], extra: { reqs: string[]; current: string; sources: string[] }) {
  const list = (h: string, xs: string[]) => (xs.length ? `## ${h}\n${xs.map((x) => `- ${x}`).join("\n")}\n` : "");
  return [
    `## the story\n${b.narrative}\n`,
    `## angle\n${b.angle}\n`,
    list("why this program", b.why_this_program),
    list("stories to use", b.stories_to_use),
    list("weak spots to handle", b.weaknesses_to_address),
    list("people to contact", b.people_to_contact),
    list("avoid", b.avoid),
    `## tone\n${b.tone}\n`,
    list("other requirements", extra.reqs),
    extra.current !== "this_year" ? `_the school's question: ${extra.current === "last_year" ? "last year's, this year's isn't out yet" : "not published, so this is a base essay to adapt"}_\n` : "",
    list("sources", extra.sources.slice(0, 8)),
  ].join("\n");
}

// ---------------------------------------------------------------------------
// writer
// ---------------------------------------------------------------------------
const WRITER_SYSTEM = `you are the writer on an application platform for bachelor's, master's and PhD applicants. match the register to the level: a bachelor's personal statement sounds like a thoughtful school-leaver, not a professional; a PhD research statement is precise about questions, methods and fit with faculty. you draft application essays FOR the applicant to edit and own. they will rewrite it in their own words before submitting; your job is a strong, honest first draft.

non-negotiable:
- every fact, number, name, date and achievement must come from the applicant's fact sheet. if it isn't there, it doesn't go in. no invented anecdotes, quotes, feelings attributed to specific moments, or outcomes.
- never use a disputed figure (listed separately). describe that achievement without the number.
- answer the exact prompt, inside the limit.
- their own answers to our questions are the heart of the essay (their_own_answers and stories in the fact sheet, and the ones given for this essay below). build it around them, and keep their way of saying a thing where it's clear.
- when the prompt asks for something the facts don't have, leave that part short or out. never fill the gap with general statements about passion, dedication or skills.
- never leave placeholders, brackets or "[insert ...]". if the brief has no program specifics, write a short honest fit paragraph from what it does have.
- no superlatives or firsts ("most senior", "first ever", "largest") unless the fact sheet says exactly that. don't turn volume into revenue or a pipeline into sales.

how it should read:
- first person, plain, specific, confident without bragging. short paragraphs. concrete over abstract: show what they did and what changed, with numbers.
- the program-specific part must name real things from the strategy brief, not generic praise.
- no clichés, no grand openings, no "ever since I was a child", no thesaurus words. it should sound like a sharp person talking, not like ai.
- list every factual claim you made and which fact-sheet item supports it.`;

export const Draft = z.object({
  essay: z.string(),
  claims: z.array(z.object({ claim: z.string(), basis: z.string() })),
  stories_used: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// red team
// ---------------------------------------------------------------------------
const REDTEAM_SYSTEM = `you are the red team on an application platform for bachelor's, master's and PhD applicants. you read a draft as the toughest admissions reader at this program would, and you fact-check it against the applicant's fact sheet.

check, in order:
1. truth (the most important check): list in unsupported_claims every checkable statement of fact that the fact sheet doesn't support or contradicts, and nothing else: numbers, money, dates and sequences, job titles, organisations, awards, outcomes, firsts/superlatives, or anything using a disputed figure. a rounded-up number or an upgraded title counts. sentence: the whole sentence, copied from the draft exactly as it stands. why: in a few plain words, what the fact sheet says instead, or that it doesn't say.
   do NOT put these in unsupported_claims: the applicant's reflections, lessons, motives or feelings ("this taught me..."), reasonable paraphrase ("built" vs "developed"), things you judge supported or low-risk, or omissions. put real concerns about those in issues as low severity, or leave them out. never list an item and then call it fine.
2. the prompt: does it answer every part of what was asked?
3. reasons for this program: specific and real, or generic praise that would fit any school?
4. the reader's doubts: are the applicant's weak spots handled or ignored?
5. writing: clichés, filler, ai-sounding phrasing (${CLICHES.slice(0, 8).join(", ")}...), vague claims without evidence, weak opening, weak ending.
verdict "pass" only if it's genuinely ready for the applicant to personalise. give fixes the writer can act on.
ask: the writer can only use what the applicant has told us. when what holds this draft back is a real example, a result or a reason that isn't in the fact sheet, ask the applicant for it: one question, at most 25 words, plain English, about one thing that happened or one thing they think. "" when better writing would fix it, when nothing is missing, or when it's a private matter (health, faith, politics, family troubles).`;

export const Review = z.object({
  verdict: z.enum(["pass", "revise"]),
  score: z.string(), // 1-10
  unsupported_claims: z.array(z.object({ sentence: z.string(), why: z.string() })),
  ask: z.string(), // one question only the applicant can answer, or ""
  issues: z.array(z.object({ severity: z.enum(["high", "medium", "low"]), issue: z.string(), fix: z.string() })),
  summary: z.string(),
});

// questions asked for this essay since its first draft: one at a time, and only so many
async function askedAfterDraft(userId: string, artifactId: string): Promise<number> {
  const db = admin();
  const { data: first } = await db.from("artifact_versions").select("created_at").eq("artifact_id", artifactId).order("version").limit(1).maybeSingle();
  if (!first) return 0;
  const { count } = await db.from("portal_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("sheet_key", essayKey(artifactId)).gt("created_at", first.created_at as string);
  return count ?? 0;
}

// the draft without the sentences we couldn't match: a version of its own, so what was taken out can be seen
async function saveCut(userId: string, artifactId: string, from: number, cut: { text: string; cut: string[] }, critique: Record<string, unknown>) {
  const db = admin();
  const { data: art } = await db.from("artifacts").select("current_version").eq("id", artifactId).maybeSingle();
  if (art?.current_version !== from) return; // somebody has written since
  const words = (cut.text.match(/\S+/g) ?? []).length;
  const { error } = await db.from("artifact_versions").insert({ artifact_id: artifactId, user_id: userId, version: from + 1, content: cut.text, author: "agent:writer", critique: { ...critique, status: "ready", strong: false, unsupported_claims: [], lines: [], cut: cut.cut, words, hit_round_cap: true } });
  if (error) throw new Error(error.message);
  await db.from("artifacts").update({ current_version: from + 1 }).eq("id", artifactId);
}

const TEXT_KINDS = new Set(["statement_of_purpose", "personal_statement", "short_answer", "scholarship_essay", "diversity_statement", "research_proposal", "other"]);

export const writer: Record<string, Handler> = {
  "strategist.plan": async (job) => {
    const { applicationId } = job.payload as { applicationId: string };
    const db = admin();
    // the round may have closed since this was queued: no essays for a school that won't take them (lib/deadline-check)
    const closed = await closedNow(applicationId).catch(() => null);
    if (closed) {
      await sayClosed(job.user_id, applicationId, closed);
      return { skipped: "closed", date: closed.date };
    }
    const profile = await getProfile(job.user_id);
    const { app, program, school } = await loadApp(job.user_id, applicationId);
    const { data: row } = await db.from("profiles").select("target_term").eq("id", job.user_id).single();

    const level = levelOf(profile);
    const fallback = defaultEssay(level);
    const award = isScholarship(program);
    // prompts earlier Ivyward applicants to this program found: a head start, still checked against the official page
    const knownP = await knownPrompts(school.id, program.id).catch(() => []);
    const where = `${award ? "scholarship" : "program"}: ${program.name} (${program.degree}) at ${school.name}${school.country ? `, ${school.country}` : ""}
official page: ${program.url ?? "(find it)"}
intake: ${row?.target_term ?? "fall-2027"}. today: ${today()}.`;
    // what the school asks them to write, before anything else
    const question = await research({
      userId: job.user_id,
      agent: "strategist",
      jobId: job.id,
      system: QUESTION_SYSTEM,
      prompt: `${where}
${award ? `\nthis is a scholarship's own application, not a degree's: also note its conditions (citizenship, field, level, a university offer first?), its interview or assessment stages, its deadline and where to apply.\n` : ""}${knownP.length ? `\nquestions earlier applicants to this program found this cycle (confirm they're still the official ones, and look for any that are missing):\n${knownP.map((k) => `- ${k.title}${k.word_limit ? ` (${k.word_limit} words)` : ""}: ${k.prompt}`).join("\n")}\n` : ""}
what does this application ask its applicants to write?`,
      maxSearches: 2,
      maxFetches: 2,
    });
    const sheetText = JSON.stringify(await safeFactSheet(job.user_id, profile));
    const found = await research({
      userId: job.user_id,
      agent: "strategist",
      jobId: job.id,
      system: STRATEGIST_SYSTEM,
      prompt: `${levelGuide(level)}
${award ? `\nTHIS IS A SCHOLARSHIP APPLICATION, not a degree program. position the applicant for what this award rewards (leadership, impact, field, returning home, need...), using only their real facts. why_this_program = why this award fits them.\n` : ""}
${where}
recon's earlier read on fit: ${app.fit_reasoning ?? "none"}
recon's suggested angle: ${app.angle ?? "none"}

what the application asks them to write (looked up already):
${question.text.slice(0, 6000)}

applicant fact sheet:
${sheetText}

research the program closely enough to position this applicant specifically.`,
      maxSearches: 1,
      maxFetches: 2,
    });
    await dropStarters(job.user_id).catch(() => {});
    const before = await askedBefore(job.user_id).catch(() => []);

    const { output: plan, runId } = await runStructured({
      userId: job.user_id,
      agent: "strategist",
      jobId: job.id,
      tier: "write",
      think: "medium",
      promptVersion: "plan-v2",
      system: `turn the research notes into a structured application plan.${award ? " this is a scholarship application: list its own essays, and put eligibility conditions (e.g. 'needs a university offer first'), interview stages and the referee rules in other_requirements." : ""} references_needed: how many recommendation letters or referees it asks for, as digits ("0" only when an official page lists what to send and letters aren't in it, or says it takes none; "" when no page says). essays: only ones the notes say this application asks for; prompt text verbatim where the notes have it; word_limit as digits ("" if none; convert character limits to roughly words/6 and say so in the title). from: "this_year" only when an official page shows this question for this intake or for the round that's open now; "last_year" when the page shows it for an earlier one. if the notes found no question at all, include one ${fallback.kind} titled "${fallback.title}" with prompt "${fallback.prompt}", word_limit "${fallback.limit}" and from "none". asks_for_writing: "no" only when an official page lists what to send with the application and there's nothing to write in it: then essays is empty.
questions: what to ask the applicant before anything is written. an essay needs real moments, and only they know them. for each essay three to five when the fact sheet is thin, fewer when it holds most of what's needed, none when it holds it all; six at most over all the essays, the most useful first. essay: that essay's title. ask: one thing, at most 25 words, plain English for someone reading it on a phone in their second language, and about them, not about the school: something that happened and what they did, what changed because of it (a number if they have one), why this subject, what they want to do after. use what the fact sheet says, so it's easy to answer ("You kept the clinic's records for two years. What did you change that people still use?"). never ask for what the fact sheet already says, for something they'd have to look up, or about private matters (health, faith, politics, family troubles).${before.length ? ` they've been asked these already, so don't ask them again:\n${before.slice(0, 40).map((q) => `- ${q}`).join("\n")}\n` : ""}
brief: use only facts from this fact sheet ("[disputed figure]" = unconfirmed, don't use):\n${sheetText}. why_this_program must name real, specific things from the notes; if the notes have none, say "research didn't find program specifics" instead of inventing.`,
      prompt: `what the application asks them to write:\n${question.text}\n\nresearch notes:\n${found.text}`,
      schema: Plan,
      maxTokens: 8000,
    });
    // whose question it is: all this year's, some of them last year's, or one we made up because the school shows none
    const current: From = plan.essays.length ? (plan.essays.every((e) => e.from === "this_year") ? "this_year" : plan.essays.some((e) => e.from === "last_year") ? "last_year" : "none") : plan.asks_for_writing === "no" ? "this_year" : "none";

    // the brief lives as an artifact so it has versions and the user can read it
    const briefText = briefToText(plan.brief, { reqs: plan.other_requirements, current, sources: [...new Set([...question.sources, ...found.sources])] });
    const { data: existingBrief } = await db.from("artifacts").select("id, current_version").eq("application_id", applicationId).eq("kind", "strategy").maybeSingle();
    let briefId = existingBrief?.id as string | undefined;
    const briefVersion = (existingBrief?.current_version ?? 0) + 1;
    if (!briefId) {
      const { data, error } = await db
        .from("artifacts")
        .insert({ user_id: job.user_id, application_id: applicationId, kind: "strategy", title: "positioning brief", current_version: 0 })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      briefId = data.id as string;
    }
    await db.from("artifact_versions").insert({ artifact_id: briefId, user_id: job.user_id, version: briefVersion, content: briefText, author: "agent:strategist" });
    await db.from("artifacts").update({ current_version: briefVersion }).eq("id", briefId);
    await db.from("applications").update({ angle: plan.brief.angle }).eq("id", applicationId);

    // the official prompts, for the next applicant to this program (only the ones the research says are this cycle's)
    const official = plan.essays.filter((e) => e.from === "this_year");
    if (official.length) await learnPrompts(job.user_id, school.id, program.id, official.map((e) => ({ title: e.title, prompt: e.prompt, word_limit: parseInt(e.word_limit, 10) || null, kind: e.kind }))).catch(() => {});

    // one artifact per written requirement; reuse by title so re-planning doesn't duplicate
    const { data: have } = await db.from("artifacts").select("id, title").eq("application_id", applicationId).neq("kind", "strategy");
    const byTitle = new Map((have ?? []).map((a) => [String(a.title).toLowerCase(), a.id as string]));
    const toWrite: { id: string; title: string }[] = [];
    for (const e of plan.essays) {
      const limit = parseInt(e.word_limit, 10) || null;
      // when it isn't this year's question, the student reads that above the essay
      const prompt = promptSaying(e.from, e.prompt);
      let id = byTitle.get(e.title.toLowerCase());
      if (id) {
        await db.from("artifacts").update({ prompt, word_limit: limit, kind: e.kind }).eq("id", id);
      } else {
        const { data, error } = await db
          .from("artifacts")
          .insert({ user_id: job.user_id, application_id: applicationId, kind: e.kind, title: e.title, prompt, word_limit: limit, current_version: 0 })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        id = data.id as string;
      }
      if (TEXT_KINDS.has(e.kind)) toWrite.push({ id, title: e.title });
    }

    // ask first, write second: an essay with questions waits for the answers (not when the school closes tomorrow), and the
    // others are written now. somebody who has a list of questions open already gets only the most useful two
    const hours = waitsFor(app.target_deadline as string | null);
    const room = Math.max(2, 8 - (await openAsks(job.user_id).catch(() => 0)));
    const wanted = hours ? questionsFor(plan.questions, toWrite, before).slice(0, room) : [];
    const asked = wanted.length ? await askForEssays({ userId: job.user_id, applicationId, questions: wanted, school: school.name }) : 0;
    for (const e of toWrite) {
      const key = `draft:${e.id}:${job.id}`;
      if (asked && wanted.some((w) => w.artifactId === e.id)) await holdDraft({ userId: job.user_id, artifactId: e.id, round: 1, hours, key, parentJobId: job.id });
      else {
        await dropHeld(job.user_id, e.id);
        await enqueue({ userId: job.user_id, agent: "writer", task: "draft", payload: { artifactId: e.id, round: 1 }, idempotencyKey: key, parentJobId: job.id });
      }
    }
    const queued = toWrite.length;

    // money before submitting: a letter asking for the fee to be waived, only where the school's own rules let somebody like
    // them ask (lib/fee-waiver)
    const { data: fee } = award ? { data: null } : await db.from("programs").select("app_fee_usd, fee_waiver").eq("id", program.id).maybeSingle();
    if (fee && fee.app_fee_usd !== 0 && wayIn(fee.fee_waiver as string | null, { citizenship: profile.identity.citizenship }).way === "ask")
      await enqueue({
        userId: job.user_id,
        agent: "closer",
        task: "fee_waiver",
        payload: { applicationId },
        idempotencyKey: `fee_waiver:${applicationId}`,
        parentJobId: job.id,
      });
    // referees: ask the applicant's recommenders in good time, with the deadline and what it's for
    const refs = countOf(plan.references_needed);
    if (refs)
      await enqueue({
        userId: job.user_id,
        agent: "closer",
        task: "reference_requests",
        payload: { applicationId, count: Math.min(refs, 4) },
        idempotencyKey: `refs:${applicationId}`,
        parentJobId: job.id,
      });

    await logEvent({
      userId: job.user_id,
      actor: "agent:strategist",
      action: "application.planned",
      applicationId,
      programId: program.id,
      schoolId: school.id,
      agentRunId: runId,
      reasoning: plan.brief.narrative,
      // the documents page and the per-application checklist (lib/doc-data) read these
      context: { essays: plan.essays.length, drafting: queued, asked, prompts: ({ this_year: "yes", last_year: "last_cycle", none: "unknown" } as const)[current], references: refs, no_references: refs === 0, requirements: plan.other_requirements.slice(0, 12) },
    });
    // the documents this school needs that aren't on file yet: asked for by name, school and deadline
    await askForMissingDocs(job.user_id, applicationId).catch(() => {});
    // nothing to write for this school: it's theirs to sign now (lib/no-essays). left waiting, it would wait for good
    if (!plan.essays.some((e) => !NOT_AN_ESSAY.has(e.kind))) await markReadyForReview(job.user_id, applicationId, { job: job.id }).catch(() => false);
    return { essays: plan.essays.length, drafting: queued, asked };
  },

  "writer.draft": async (job) => {
    const { artifactId, round, userNotes, strict, hold } = job.payload as { artifactId: string; round: number; userNotes?: string; strict?: boolean; hold?: boolean };
    const db = admin();
    const { data: art, error } = await db
      .from("artifacts")
      .select("id, application_id, kind, title, prompt, word_limit, current_version")
      .eq("id", artifactId)
      .eq("user_id", job.user_id)
      .single();
    if (error || !art) throw new Error("artifact not found");

    // signed since this was queued: its essays stay as they were signed (lib/signed)
    const { data: signedApp } = await db.from("applications").select("status").eq("id", art.application_id).maybeSingle();
    if (signedApp && essayLock(signedApp.status as string) !== "open") return { skipped: "signed" };

    // it waited for one more answer and none came: the draft they have is true, so it's theirs to read. writing it again
    // with nothing new would only cost (lib/essay-questions)
    if (hold && art.current_version) {
      const { data: cur } = await db.from("artifact_versions").select("id, created_at, author, critique, user_approved_at").eq("artifact_id", artifactId).eq("version", art.current_version).maybeSingle();
      const theirs = !!cur && (/^user/.test((cur.author as string | null) ?? "") || !!cur.user_approved_at); // never over their own words
      if (cur && (theirs || !(await answeredSince(job.user_id, artifactId, cur.created_at as string)))) {
        if (!theirs) await db.from("artifact_versions").update({ critique: { ...((cur.critique as object | null) ?? {}), status: "ready" } }).eq("id", cur.id);
        await markReadyForReview(job.user_id, art.application_id as string).catch(() => false);
        return { skipped: theirs ? "theirs now" : "no new answers" };
      }
    }

    // a piece is being (re)written: the application is with the agents again until the review passes
    await db.from("applications").update({ status: "preparing" }).eq("id", art.application_id).eq("status", "ready_for_review");
    const profile = await getProfile(job.user_id);
    const { program, school } = await loadApp(job.user_id, art.application_id);
    const [{ data: brief }, { data: prev }, disputed, said] = await Promise.all([
      db.from("artifacts").select("artifact_versions(content, version)").eq("application_id", art.application_id).eq("kind", "strategy").maybeSingle(),
      art.current_version
        ? db.from("artifact_versions").select("content, critique, author").eq("artifact_id", artifactId).eq("version", art.current_version).maybeSingle()
        : Promise.resolve({ data: null }),
      disputedTopics(job.user_id),
      ownAnswers(job.user_id).catch(() => []),
    ]);
    const mine = said.filter((x) => x.essay === artifactId).reverse();
    const briefText = ((brief?.artifact_versions as { content: string; version: number }[] | undefined) ?? []).sort((a, b) => b.version - a.version)[0]?.content ?? "(no brief)";

    const revising = !!prev;
    const { output, runId } = await runStructured({
      userId: job.user_id,
      agent: "writer",
      jobId: job.id,
      tier: "essay",
      promptVersion: "write-v2",
      system: WRITER_SYSTEM,
      cachePrefix: `applicant fact sheet (the only source of facts; "[disputed figure]" means the applicant hasn't confirmed that number, so leave it out):\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`,
      prompt: `${isScholarship(program) ? `scholarship application: ${program.name}, awarded by ${school.name}. write for the scholarship's selection panel (what the award rewards), not an admissions office.` : `program: ${program.name} (${program.degree}) at ${school.name}`}
piece: ${art.title} (${art.kind})
prompt: ${art.prompt ?? "(none given)"}
word limit: ${art.word_limit ?? "none"}

strategy brief:
${briefText}
${mine.length ? `\nwhat they told us for this essay, in their own words:\n${mine.map((x) => `- we asked: ${x.question}\n  they said: ${x.answer}`).join("\n")}\n` : ""}
disputed figures (never use these numbers): ${disputed.join("; ") || "none"}
${
  revising
    ? `\nprevious draft (${prev!.author}):\n${prev!.content}\n\nreview of it:\n${JSON.stringify(prev!.critique ?? {})}\n${userNotes ? `\nthe applicant's own notes, follow them:\n${userNotes}\n` : ""}${
    strict
      ? `\nFINAL PASS: delete or rewrite every sentence containing any of these unsupported claims, using only what the fact sheet says. add nothing new. it's fine if the essay gets shorter:\n${((prev!.critique as { unsupported_claims?: string[] } | null)?.unsupported_claims ?? []).map((c) => `- ${c}`).join("\n")}`
      : `\nrevise: first remove or correct EVERY unsupported claim listed in the review (each one, no exceptions), then fix high and medium issues, keep what works.`
  }`
    : "\nwrite the first draft."
}`,
      schema: Draft,
      maxTokens: 6000,
    });

    const version = (art.current_version ?? 0) + 1;
    const { data: v, error: verr } = await db
      .from("artifact_versions")
      .insert({ artifact_id: artifactId, user_id: job.user_id, version, content: output.essay.trim(), author: "agent:writer", critique: { status: "reviewing", round, claims: output.claims } })
      .select("id")
      .single();
    if (verr) throw new Error(verr.message);
    await db.from("artifacts").update({ current_version: version }).eq("id", artifactId);
    await enqueue({ userId: job.user_id, agent: "redteam", task: "review", payload: { versionId: v.id, round, ...(strict ? { strict: true } : {}) }, parentJobId: job.id });
    await logEvent({
      userId: job.user_id,
      actor: "agent:writer",
      action: revising ? "artifact.revised" : "artifact.drafted",
      applicationId: art.application_id,
      artifactVersionId: v.id as string,
      agentRunId: runId,
      context: { title: art.title, round, stories: output.stories_used, userNotes: !!userNotes },
    });
    return { version };
  },

  "redteam.review": async (job) => {
    const { versionId, round, strict } = job.payload as { versionId: string; round: number; strict?: boolean };
    const db = admin();
    const { data: v, error } = await db
      .from("artifact_versions")
      .select("id, artifact_id, version, content, critique, artifacts(id, application_id, title, kind, prompt, word_limit)")
      .eq("id", versionId)
      .eq("user_id", job.user_id)
      .single();
    if (error || !v) throw new Error("version not found");
    const art = v.artifacts as unknown as { id: string; application_id: string; title: string; kind: string; prompt: string | null; word_limit: number | null };
    const profile = await getProfile(job.user_id);
    const { app, program, school } = await loadApp(job.user_id, art.application_id);
    const disputed = await disputedTopics(job.user_id);

    const { output: r, runId } = await runStructured({
      userId: job.user_id,
      agent: "redteam",
      jobId: job.id,
      // the fact check is what stands between a made-up claim and an admissions office: the strongest model, thinking
      tier: "check",
      think: "medium",
      promptVersion: "review-v2",
      system: REDTEAM_SYSTEM,
      cachePrefix: `applicant fact sheet (the only source of facts; "[disputed figure]" means the applicant hasn't confirmed that number, so leave it out):\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`,
      prompt: `${isScholarship(program) ? `scholarship application: ${program.name}, awarded by ${school.name}. write for the scholarship's selection panel (what the award rewards), not an admissions office.` : `program: ${program.name} (${program.degree}) at ${school.name}`}
piece: ${art.title}
prompt: ${art.prompt ?? "(none)"}
word limit: ${art.word_limit ?? "none"}

disputed figures (using any of these is an unsupported claim): ${disputed.join("; ") || "none"}

draft:
${v.content}`,
      schema: Review,
      maxTokens: 4000,
    });

    const limit = withinLimit(v.content, art.word_limit);
    const cliches = clichesIn(v.content);
    const holes = placeholdersIn(v.content);
    const claims = r.unsupported_claims.filter((c) => c.sentence.trim());
    const over = !!art.word_limit && limit.words > art.word_limit;
    // one more question, if it's one worth sending and there's time to wait for the answer
    const hours = waitsFor(app.target_deadline as string | null);
    const again = r.ask.trim() ? questionsFor([{ essay: art.title, ask: r.ask }], [{ id: art.id, title: art.title }], await askedBefore(job.user_id).catch(() => [])) : [];
    const check = afterCheck({ passed: r.verdict === "pass", claims: claims.length, holes: holes.length, over, ask: again.length > 0 }, { round, strict, asked: await askedAfterDraft(job.user_id, art.id), canWait: hours > 0 });
    // what's left in it that we can't match is taken out by us, sentence by sentence. when that can't be done, it's the
    // student's to change, and it isn't ready until they have (lib/essay-questions)
    const cut = check.next === "cut" ? cutSentences(v.content, [...claims.map((c) => c.sentence), ...holes]) : null;
    const status = check.next === "ready" ? "ready" : check.next === "ask" ? "asking" : check.next === "cut" && !cut ? "blocked" : "revising";
    const critique = {
      ...((v.critique as object) ?? {}),
      status,
      round,
      verdict: r.verdict,
      score: parseFloat(r.score) || null,
      strong: check.strong,
      unsupported_claims: claims.map((c) => `“${c.sentence.trim()}” ${c.why.trim()}`.trim()),
      lines: claims.map((c) => c.sentence.trim()), // the same, as they stand in the draft
      issues: [
        ...(limit.ok ? [] : [{ severity: "high", issue: limit.note, fix: "cut or expand to fit the limit" }]),
        ...(cliches.length ? [{ severity: "medium", issue: `clichés: ${cliches.join(", ")}`, fix: "replace with something specific to you" }] : []),
        ...(holes.length ? [{ severity: "high", issue: `placeholders left in: ${holes.join(", ")}`, fix: "write the real content or cut the sentence" }] : []),
        ...r.issues,
      ],
      summary: r.summary,
      words: limit.words,
      hit_round_cap: check.next === "ready" && !check.strong,
    };
    await db.from("artifact_versions").update({ critique }).eq("id", versionId);

    if (check.next === "again" || check.next === "strict") {
      await enqueue({
        userId: job.user_id,
        agent: "writer",
        task: "draft",
        payload: { artifactId: art.id, round: round + 1, ...(check.next === "strict" ? { strict: true } : {}) },
        parentJobId: job.id,
      });
    }
    if (check.next === "ask") {
      await holdDraft({ userId: job.user_id, artifactId: art.id, round: round + 1, hours, key: `ask:${versionId}`, parentJobId: job.id });
      // it couldn't be asked (a race with the same question): nothing to wait for
      if (!(await askForEssays({ userId: job.user_id, applicationId: art.application_id, questions: again, school: school.name, again: true }))) await db.from("jobs").update({ run_at: new Date().toISOString() }).eq("user_id", job.user_id).eq("idempotency_key", `ask:${versionId}`).eq("status", "queued");
    }
    if (cut) await saveCut(job.user_id, art.id, v.version as number, cut, critique);
    if (status === "blocked") await tellOfLines(job.user_id, { applicationId: art.application_id, artifactId: art.id, school: school.name, lines: claims.length || holes.length });
    // the last piece of this application just became ready: tell the applicant it's their turn
    const step = check.next === "ready" || cut ? "ready" : "revise";
    if (step === "ready") await markReadyForReview(job.user_id, art.application_id).catch(() => false);
    await logEvent({
      userId: job.user_id,
      actor: "agent:redteam",
      action: step === "ready" ? "artifact.ready_for_user" : "artifact.sent_back",
      applicationId: art.application_id,
      artifactVersionId: versionId,
      agentRunId: runId,
      reasoning: r.summary,
      context: { title: art.title, round, score: r.score, unsupported: claims.length, strong: check.strong, next: cut ? "cut" : status === "blocked" ? "blocked" : check.next },
    });
    return { step, next: check.next, score: r.score, strong: check.strong };
  },
};
