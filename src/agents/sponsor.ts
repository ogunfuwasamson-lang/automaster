import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { research } from "@/lib/research";
import { runStructured } from "@/lib/llm";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { getProfile } from "@/lib/profile-store";
import { LEVEL_LABEL, levelOf } from "@/lib/profile";
import { safeFactSheet } from "./writer";
import { loadMove } from "@/lib/move-data";
import { draftEmail, draftReady } from "@/lib/drafts";
import { moveOn } from "@/lib/move-switches";
import type { MoveFacts, SponsorIdea, SponsorRow } from "@/lib/move-types";

// asking the people an applicant has worked with to help fund their studies (founder's idea, 4 dec 2026): many
// employers have an education budget, and a former boss may help out of goodwill. the agents suggest who to ask from
// the applicant's work history and look up each company's published tuition support; the applicant adds the
// people; each email is drafted from their own facts and waits for them to read and send (lib/policy
// email.personal). one follow-up at most. never pushy, never a guilt trip, never a made-up need.

const http = (u: string) => (/^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : "");

const RELATION: Record<SponsorRow["relationship"], string> = {
  manager: "their current line manager",
  employer: "their current employer (HR, learning and development, or a director)",
  former_boss: "a former boss or CEO they worked for",
  mentor: "a mentor",
  other: "someone they know professionally",
};

const DRAFT_SYSTEM = `you draft a personal email an applicant will send from their own email to someone they've worked with, asking for support towards their studies abroad. they read and can edit it before it goes.
rules:
- facts about the applicant come only from their fact sheet and the admission details given. never invent achievements, hardship or need.
- warm and respectful, written as the applicant, first person. under 220 words. no flattery, no guilt, no pressure: make it easy to say no.
- one clear, specific ask, from what the applicant wants to ask for (if they gave it) or what fits the relationship: an employer's education or tuition support (name the company's programme if the notes found one), study leave, a contribution to tuition, a laptop or the flight, a reference letter for scholarships, or an introduction.
- for a current employer or manager, offer something back where the fact sheet supports it: coming back to the company after the degree, sharing what they learn, a project during holidays. for a former boss or mentor, a goodwill ask: no bargaining.
- say what the programme is, where, when it starts and roughly what's still to find (if given), in a line each.
- end with a simple next step (a short call, or a reply), and sign with the applicant's name.
- subject: short and personal, e.g. "A question about my master's at Toronto".`;

const IDEAS_SYSTEM = `you look up, for each company an applicant has worked for, whether it publicly supports staff education: tuition assistance or reimbursement, sponsorship for a degree, study leave, scholarships for employees or alumni. official company pages and reliable news only. report each programme with its page. say plainly when nothing is published.`;

async function saveIdeas(applicationId: string, ideas: SponsorIdea[]) {
  const db = admin();
  const { data } = await db.from("move_plans").select("facts").eq("application_id", applicationId).maybeSingle();
  if (!data) return;
  await db.from("move_plans").update({ facts: { ...((data.facts as MoveFacts) ?? {}), sponsor_ideas: ideas }, updated_at: new Date().toISOString() }).eq("application_id", applicationId);
}

export const sponsor: Record<string, Handler> = {
  // who to ask, from the work history, and what each company publishes about supporting staff education
  "sponsor.suggest": async (job) => {
    if (!(await moveOn("sponsors"))) return { skipped: "switched off" };
    const applicationId = String((job.payload as { applicationId?: string }).applicationId ?? "");
    const profile = await getProfile(job.user_id);
    const work = profile.work.slice(0, 4);
    if (!work.length) return { skipped: "no work history" };
    const found = await research({
      userId: job.user_id,
      agent: "sponsor",
      jobId: job.id,
      system: IDEAS_SYSTEM,
      prompt: `companies:\n${work.map((w) => `- ${w.company} (${w.role}${w.location ? `, ${w.location}` : ""}${w.end ? `, until ${w.end}` : ", current"})`).join("\n")}`,
      maxSearches: 3,
      maxFetches: 3,
    });
    const Ideas = z.object({ ideas: z.array(z.object({ organization: z.string(), who: z.string(), why: z.string(), programme_url: z.string() })) });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "sponsor",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "sponsor-ideas-v1",
      system: "one idea per company in the list: who there to ask (current job: the line manager, then HR or learning and development; a past job: the former boss or the CEO, for goodwill), and why, in one sentence, naming the company's published programme if the notes found one. programme_url only from the notes, else \"\".",
      prompt: `work history:\n${work.map((w) => `- ${w.company}: ${w.role} (${w.start ?? "?"} to ${w.end ?? "now"})`).join("\n")}\n\nnotes:\n${found.text.slice(0, 6000)}`,
      schema: Ideas,
      maxTokens: 1500,
      lessons: false,
    });
    const evidence = `${found.text}\n${found.sources.join("\n")}`;
    const ideas: SponsorIdea[] = output.ideas.slice(0, 4).map((i) => ({ organization: i.organization.slice(0, 120), who: i.who.slice(0, 160), why: i.why.slice(0, 300), programme_url: http(i.programme_url) && evidence.includes(i.programme_url) ? i.programme_url : "" }));
    if (applicationId) await saveIdeas(applicationId, ideas);
    await logEvent({ userId: job.user_id, actor: "agent:sponsor", action: "sponsor.suggested", applicationId: applicationId || null, context: { ideas: ideas.length, with_programme: ideas.filter((i) => i.programme_url).length } });
    const withProgramme = ideas.find((i) => i.programme_url);
    await notify({
      userId: job.user_id,
      key: `sponsor-ideas:${applicationId}`,
      kind: "setup",
      title: withProgramme ? `${withProgramme.organization} supports staff education. Ask them to help?` : "Ask your employer or a former boss to help with your studies?",
      body: "Many employers have an education budget, and people you've worked with may help. Add who to ask: your agents draft each email, and nothing goes until you've read it.",
      href: "/move#sponsors",
      actionLabel: "Add who to ask",
    }).catch(() => {});
    return { ideas: ideas.length };
  },

  "sponsor.draft": async (job) => {
    if (!(await moveOn("sponsors"))) return { skipped: "switched off" };
    const { contactId } = job.payload as { contactId?: string };
    const db = admin();
    const { data: c } = await db.from("sponsor_contacts").select("*").eq("id", contactId ?? "").eq("user_id", job.user_id).maybeSingle();
    if (!c) return { skipped: "contact gone" };
    if (c.message_id) {
      const { data: m } = await db.from("messages").select("status").eq("id", c.message_id).maybeSingle();
      if (m && m.status !== "cancelled") return { skipped: "already drafted" };
    }
    const [profile, move] = await Promise.all([getProfile(job.user_id), loadMove(job.user_id)]);
    const d = move.destination;
    const idea = (move.settings?.facts.sponsor_ideas ?? []).find((i) => c.organization && i.organization.toLowerCase().includes(String(c.organization).toLowerCase().split(" ")[0]));
    const { output, runId } = await runStructured({
      userId: job.user_id,
      agent: "sponsor",
      jobId: job.id,
      promptVersion: "sponsor-draft-v1",
      system: DRAFT_SYSTEM,
      cachePrefix: `applicant fact sheet ("[disputed figure]" = unconfirmed, never use):\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`,
      prompt: `to: ${c.name}${c.role ? `, ${c.role}` : ""}${c.organization ? ` at ${c.organization}` : ""}: ${RELATION[c.relationship as SponsorRow["relationship"]]}
what the applicant wants to ask for: ${c.ask || "(not given: choose what fits the relationship)"}
${idea ? `published support at ${idea.organization}: ${idea.why}${idea.programme_url ? ` (${idea.programme_url})` : ""}` : ""}
admission: ${d ? `${LEVEL_LABEL[levelOf(profile)]} ${d.programme} at ${d.school}${d.city ? `, ${d.city}` : ""}${d.startDate ? `, starting ${d.startDate}` : ""}` : "(admission details not available)"}
still to find a year (estimate, only if given): ${move.gapUsd ? `about $${move.gapUsd.toLocaleString("en-US")}` : "(not given: don't state an amount)"}`,
      schema: z.object({ subject: z.string(), body: z.string() }),
      maxTokens: 1500,
    });
    const id = await draftEmail(job.user_id, { applicationId: null, to: c.email as string, subject: output.subject, body: output.body, purpose: "sponsor_request", actor: "agent:sponsor", runId });
    await db.from("sponsor_contacts").update({ status: "drafted", message_id: id, updated_at: new Date().toISOString() }).eq("id", c.id);
    await draftReady(job.user_id, id, `Your email to ${String(c.name).split(" ")[0]} is ready to read`, "Read it, change anything, and send it from Messages when you're happy. It goes from your own email.");
    return { drafted: id };
  },

  // eight days, no answer: one short, kind follow-up (the daily pass queues it)
  "sponsor.followup": async (job) => {
    if (!(await moveOn("sponsors"))) return { skipped: "switched off" };
    const { contactId } = job.payload as { contactId?: string };
    const db = admin();
    const { data: c } = await db.from("sponsor_contacts").select("*").eq("id", contactId ?? "").eq("user_id", job.user_id).maybeSingle();
    if (!c || c.status !== "sent") return { skipped: "not waiting on a reply" };
    const { data: first } = c.message_id ? await db.from("messages").select("subject, body, thread_id").eq("id", c.message_id).maybeSingle() : { data: null };
    const profile = await getProfile(job.user_id);
    const { output, runId } = await runStructured({
      userId: job.user_id,
      agent: "sponsor",
      jobId: job.id,
      promptVersion: "sponsor-followup-v1",
      system: "you draft one short, kind follow-up (under 90 words) to an email the applicant sent asking someone they've worked with for support towards their studies. no pressure, no guilt: a gentle check that it arrived, and that a no is fine. sign with the applicant's name (from the fact sheet).",
      cachePrefix: `applicant fact sheet:\n${JSON.stringify(await safeFactSheet(job.user_id, profile))}`,
      prompt: `to: ${c.name}\nthe first email:\nsubject: ${first?.subject ?? ""}\n${(first?.body ?? "").slice(0, 2000)}`,
      schema: z.object({ subject: z.string(), body: z.string() }),
      maxTokens: 800,
    });
    // in the same conversation as the first email (a new one if that's gone)
    let m: { id: string } | null = null;
    if (first?.thread_id) {
      const ins = await db.from("messages").insert({ user_id: job.user_id, thread_id: first.thread_id, direction: "out", subject: output.subject || `Re: ${first.subject ?? ""}`, body: output.body, to_email: c.email, purpose: "sponsor_followup", status: "draft" }).select("id").single();
      if (ins.error) throw new Error(`follow-up insert failed: ${ins.error.message}`);
      m = ins.data as { id: string };
    } else m = { id: await draftEmail(job.user_id, { applicationId: null, to: c.email as string, subject: output.subject, body: output.body, purpose: "sponsor_followup", actor: "agent:sponsor", runId }) };
    await db.from("sponsor_contacts").update({ message_id: m.id, updated_at: new Date().toISOString() }).eq("id", c.id);
    await logEvent({ userId: job.user_id, actor: "agent:sponsor", action: "email.drafted", agentRunId: runId, channel: "email", context: { messageId: m.id, purpose: "sponsor_followup" } });
    await draftReady(job.user_id, m.id as string, `A gentle follow-up to ${String(c.name).split(" ")[0]}`, "No reply in a week. Read the follow-up and send it if you'd like to: there's only ever one.");
    return { drafted: m.id };
  },
};
