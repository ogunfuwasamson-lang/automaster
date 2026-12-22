import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { research } from "@/lib/research";
import { runStructured } from "@/lib/llm";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { getProfile } from "@/lib/profile-store";
import { LEVEL_LABEL, levelOf } from "@/lib/profile";
import { detailsBrief, type PortalDetails } from "@/lib/portal-fields";
import { safeFactSheet } from "./writer";
import { toBlocks } from "./intake";
import { loadMove } from "@/lib/move-data";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { moveOn } from "@/lib/move-switches";
import type { MoveFacts, VisaFacts } from "@/lib/move-types";

// the visa: what this applicant needs for this destination, from the government's own pages (where they apply from
// their country, how appointments are booked, the published wait, the fees, the documents), and the drafting that
// saves them hours: the visa form's questions answered from their profile (they type them into the official form
// themselves: agents never submit government forms), a study plan where the visa asks for one, a letter template
// for a sponsor. after a refusal, what the letter says and what to do next.

const http = (u: string) => (/^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : "");

async function saveFacts(applicationId: string, patch: Partial<MoveFacts>) {
  const db = admin();
  const { data } = await db.from("move_plans").select("facts").eq("application_id", applicationId).maybeSingle();
  if (!data) return;
  await db.from("move_plans").update({ facts: { ...((data.facts as MoveFacts) ?? {}), ...patch }, updated_at: new Date().toISOString() }).eq("application_id", applicationId);
}

const Facts = z.object({
  where: z.string(),
  book_url: z.string(),
  wait: z.string(),
  processing: z.string(),
  fees: z.array(z.object({ what: z.string(), amount: z.string(), url: z.string() })),
  documents: z.array(z.string()),
  notes: z.array(z.string()),
});

const Doc = z.object({ markdown: z.string() });

export const visa: Record<string, Handler> = {
  "visa.prepare": async (job) => {
    if (!(await moveOn("visa"))) return { skipped: "switched off" };
    const m = await loadMove(job.user_id);
    const d = m.destination;
    if (!d || d.status !== "accepted") return { skipped: "no accepted offer" };
    const dest = destinationFor(d.country, d.city || d.school);
    const steps = visaSteps(d.country);
    const profile = await getProfile(job.user_id);
    const { data: prof } = await admin().from("profiles").select("portal_details").eq("id", job.user_id).maybeSingle();
    const details = (prof?.portal_details ?? {}) as PortalDetails;
    const residence = profile.identity.country_of_residence ?? profile.identity.citizenship ?? "unknown";
    const found = await research({
      userId: job.user_id,
      agent: "visa",
      jobId: job.id,
      system: "you research a student visa from official government pages only (the destination's immigration authority, its embassy or consulate in the applicant's country, and the visa application centre it names). report each fact with its page. never use agents, forums or blogs. say plainly when a page doesn't give something.",
      prompt: `${steps.name} for ${dest.name}, for a citizen of ${m.citizenship ?? "unknown"} living in ${residence}, admitted to ${d.programme} at ${d.school}${d.startDate ? ` starting ${d.startDate}` : ""}.
find: where they apply or are interviewed from ${residence} (the embassy, consulate or visa centre and its city), how appointments are booked and the booking page, the published wait for an appointment there (for the US: travel.state.gov's wait time for that post), typical processing time, every fee with its amount and official payment page, the documents this nationality needs (including any tuberculosis test, medical, police certificate or proof of funds rule), and anything that changed recently.
official start page: ${dest.visaUrl || "(find it)"}`,
      maxSearches: 4,
      maxFetches: 5,
    });
    const { output } = await runStructured({ userId: job.user_id, agent: "visa", jobId: job.id, tier: "cheap", promptVersion: "visa-facts-v1", system: "copy the visa facts from the notes into the fields. only facts with a source; \"\" or [] when the notes don't give it. urls only from the notes. fee amounts as written, with their currency.", prompt: `${found.text}\n\nsources:\n${found.sources.join("\n")}`, schema: Facts, maxTokens: 2500, lessons: false });
    const evidence = `${found.text}\n${found.sources.join("\n")}`;
    const visaFacts: VisaFacts = {
      where: output.where.slice(0, 200),
      book_url: http(output.book_url) && evidence.includes(output.book_url) ? output.book_url : "",
      wait: output.wait.slice(0, 200),
      processing: output.processing.slice(0, 200),
      fees: output.fees.slice(0, 6).map((f) => ({ what: f.what.slice(0, 80), amount: f.amount.slice(0, 40), url: http(f.url) && evidence.includes(f.url) ? f.url : "" })),
      documents: output.documents.slice(0, 15).map((x) => x.slice(0, 200)),
      notes: output.notes.slice(0, 5).map((x) => x.slice(0, 300)),
      sources: found.sources.slice(0, 10),
      checked_at: new Date().toISOString(),
    };
    // the form's questions, answered from what the profile holds. passport and ID numbers are never stored: those
    // lines say where to copy them from
    const sheet = await safeFactSheet(job.user_id, profile);
    const { output: answers } = await runStructured({
      userId: job.user_id,
      agent: "visa",
      jobId: job.id,
      promptVersion: "visa-answers-v1",
      system: `you prepare an answer sheet for a student visa form (${steps.name}), in markdown: the form's main sections as headings, each question with the applicant's answer from the profile below, in the form's own order as far as you know it. rules: only facts from the profile; where the profile doesn't have it, write "(add this)"; passport number, national ID number and similar: write "(copy from your passport)" and never anything else; questions about refusals, criminal history or health: write "(answer this yourself, truthfully)". end with a short "before you submit" list: check every date against your passport, the school's visa document and your bank statements. plain words.`,
      cachePrefix: `profile:\n${JSON.stringify(sheet)}\nform details on file:\n${detailsBrief(details, "all")}`,
      prompt: `destination: ${dest.name}; school: ${d.school}; programme: ${d.programme} (${LEVEL_LABEL[levelOf(profile)]})${d.startDate ? `; starts ${d.startDate}` : ""}; the school's visa document: ${dest.visaDoc}.`,
      schema: Doc,
      maxTokens: 5000,
    });
    const patch: Partial<MoveFacts> = { visa: visaFacts, visa_answers: { md: answers.markdown.slice(0, 20_000), at: new Date().toISOString() } };
    // Canada asks for a study plan; others welcome a short statement of purpose with the funds: a first draft
    if (dest.key === "canada" || dest.key === "uk" || dest.key === "australia") {
      const { output: st } = await runStructured({
        userId: job.user_id,
        agent: "visa",
        jobId: job.id,
        promptVersion: "visa-statement-v1",
        system: "draft the study plan or statement of purpose a student visa application asks for, in markdown, as the applicant (first person): why this programme and school, how it builds on their studies and work, their plan after graduating (including returning home where the fact sheet supports it), and how they will pay (from the fact sheet only). 400 to 600 words. only facts from the fact sheet; mark anything they must add as (add this). never invent ties, funds or plans.",
        cachePrefix: `fact sheet:\n${JSON.stringify(sheet)}`,
        prompt: `visa: ${steps.name} (${dest.name}); school: ${d.school}; programme: ${d.programme}; funding gap estimate: ${m.gapUsd != null ? `$${m.gapUsd}` : "unknown"}; pledges: ${m.pledgesUsd ? `$${m.pledgesUsd}` : "none"}.`,
        schema: Doc,
        maxTokens: 3000,
      });
      patch.visa_statement = { md: st.markdown.slice(0, 15_000), at: new Date().toISOString() };
    }
    if (m.pledgesUsd > 0) {
      patch.sponsor_letter = {
        md: `**Letter of financial support (template for your sponsor to put on their letterhead and sign)**\n\nTo: the visa officer, ${dest.name}\n\nI, (sponsor's full name), (role) at (organisation), confirm that I will support ${profile.identity.full_name ?? "(applicant's name)"} during their ${d.programme} at ${d.school}${d.startDate ? `, starting ${d.startDate}` : ""}, with (amount and currency) towards (tuition / living costs), paid by (date or schedule).\n\nI enclose (bank statement or payslips covering the amount). Contact me at (email, phone) for any question.\n\nSigned, (name), (date)`,
        at: new Date().toISOString(),
      };
    }
    await saveFacts(d.id, patch);
    await logEvent({ userId: job.user_id, actor: "agent:visa", action: "visa.prepared", applicationId: d.id, context: { fees: visaFacts.fees.length, documents: visaFacts.documents.length, statement: !!patch.visa_statement } });
    await notify({ userId: job.user_id, key: `visa-pack:${d.id}`, kind: "info", title: `Your ${steps.name} pack is ready`, body: `Where you apply${visaFacts.where ? ` (${visaFacts.where})` : ""}, the fees, the documents, the published wait, and the form's questions answered from your profile. Check every line against your passport before you type it in.`, href: "/move#visa", actionLabel: "Open it", email: true }).catch(() => {});
    return { prepared: true };
  },

  // a refusal: what the letter says, what can be fixed, whether to reapply or ask the school to defer
  "visa.refusal": async (job) => {
    if (!(await moveOn("visa"))) return { skipped: "switched off" };
    const p = job.payload as { applicationId?: string; documentId?: string; text?: string };
    const db = admin();
    let content: Awaited<ReturnType<typeof toBlocks>> | string = p.text ?? "";
    if (p.documentId) {
      const { data: doc } = await db.from("documents").select("storage_path, mime_type, filename").eq("id", p.documentId).eq("user_id", job.user_id).maybeSingle();
      if (doc) {
        const { data: file } = await db.storage.from("documents").download(doc.storage_path);
        if (file) content = await toBlocks(Buffer.from(await file.arrayBuffer()), doc.mime_type ?? "", doc.filename).catch(() => p.text ?? "");
      }
    }
    if (!content || (typeof content === "string" && content.length < 20)) return { skipped: "nothing to read" };
    const m = await loadMove(job.user_id);
    const d = m.destination;
    const Read = z.object({ is_refusal: z.boolean(), is_grant: z.boolean(), reasons: z.array(z.string()), fix: z.array(z.string()), reapply: z.string(), deferral: z.boolean() });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "visa",
      jobId: job.id,
      promptVersion: "visa-refusal-v1",
      system: "you read a student visa decision. is_refusal: true only when it refuses the visa or permit. is_grant: true only when it approves or issues the visa or permit (an approval letter, a visa vignette or eVisa notice). reasons: what the letter states, in plain words (with the section or rule it cites, e.g. 214(b)). fix: what the applicant can show differently next time, only where the reasons point to it (stronger ties, clearer funds, a missing document). reapply: one or two sentences on whether and when reapplying makes sense, from the letter's own terms (some refusals can't be appealed; some can be reapplied for at once). deferral: true when a new decision is unlikely before the programme starts.",
      prompt: [...(typeof content === "string" ? [{ type: "text" as const, text: content.slice(0, 15_000) }] : content), { type: "text" as const, text: `programme starts: ${d?.startDate ?? "unknown"}; today: ${new Date().toISOString().slice(0, 10)}` }],
      schema: Read,
      maxTokens: 2000,
    });
    if (!d) return { skipped: "no admission" };
    // a grant: the visa step is done and travel comes next
    if (!output.is_refusal && output.is_grant) {
      await db.from("events").insert({ user_id: job.user_id, actor: "agent:visa", action: "journey.step", application_id: d.id, context: { key: `${d.id}:visa.granted`, done: true, auto: true } });
      await enqueue({ userId: job.user_id, agent: "travel", task: "search", payload: { applicationId: d.id }, idempotencyKey: `travel-search:${d.id}:granted` });
      await notify({ userId: job.user_id, key: `visa-granted:${d.id}`, kind: "info", title: "Your visa is granted", body: "Congratulations. Your agents move on to your flight and your first nights.", href: "/move#travel", actionLabel: "See your travel", email: true }).catch(() => {});
      return { granted: true };
    }
    if (!output.is_refusal) return { refusal: false };
    await saveFacts(d.id, { refusal: { reasons: output.reasons.slice(0, 6), fix: output.fix.slice(0, 6), reapply: output.reapply.slice(0, 400), deferral: output.deferral, at: new Date().toISOString() } });
    await logEvent({ userId: job.user_id, actor: "agent:visa", action: "visa.refused", applicationId: d.id, context: { deferral: output.deferral } });
    if (output.deferral) await enqueue({ userId: job.user_id, agent: "planner", task: "deferral", payload: { applicationId: d.id, reason: "my visa was refused and a new decision is unlikely before the programme starts" }, idempotencyKey: `deferral:${d.id}:refusal` });
    await notify({ userId: job.user_id, key: `visa-refused:${d.id}`, kind: "setup", urgent: true, title: "Your visa was refused: here's what to do next", body: `${output.reasons[0] ?? "The letter gives the reasons."} Your agents wrote down what can be shown differently${output.deferral ? ", and drafted a request to defer your place to the next intake" : ""}.`, href: "/move#visa", actionLabel: "See the plan", email: true }).catch(() => {});
    return { refusal: true };
  },
};
