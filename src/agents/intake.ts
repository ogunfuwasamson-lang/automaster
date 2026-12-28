import "server-only";
import { DOC_KIND_IDS } from "@/lib/doc-kinds";
import { refreshDocAsks } from "@/lib/doc-data";
import { foundIn, readIn } from "@/lib/doc-facts";
import * as z from "zod/v4";
import mammoth from "mammoth";
import type { ContentBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { WirePatch, fromWire, onlyNew, WIRE_GUIDE } from "@/lib/profile";
import { applyPatch, getProfile } from "@/lib/profile-store";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { scheduleConsolidate } from "./curator";
import { startShortlist } from "@/lib/kickoff";
import { notify } from "@/lib/notify";
import { sniffFile, unreadableBytesReason, UPLOAD_INSTEAD } from "@/lib/readable-file";

export const MAX_DOC_BYTES = 10 * 1024 * 1024;

export const ExtractOut = z.object({
  detected_kind: z.enum(DOC_KIND_IDS),
  summary: z.string(), // one or two lines for the documents list
  found: z.array(z.string()), // up to three short lines the applicant sees the moment it's read
  patch: WirePatch,
  issues: z.array(z.string()), // anything unreadable, inconsistent, or worth asking about
});

const SYSTEM = `you are the intake agent for a platform that runs bachelor's, master's and PhD applications to universities anywhere in the world, for applicants in any field. applicants may be school-leavers (school results, activities), graduates or researchers (publications, research experience).
you read one applicant document and pull out facts for their structured profile.

rules:
- only facts the document states. never infer, embellish, or guess. if it isn't there, leave it null or omit it.
- keep numbers exactly as written. achievements go in work[].highlights with their metrics intact.
- grades: copy the class or GPA exactly as written ("Second Class Upper", "3.62/4.00"). only fill gpa/gpa_scale when both are explicit.
- dates as written, prefer YYYY or YYYY-MM.
- for a CV, also pull 1-3 stories: concrete things the applicant did with a measurable result. title is a short handle.
- never copy passport numbers, national ID numbers, bank details, or home addresses into the profile.
- if two parts of the document disagree, or something important is unreadable, say so in issues.
- summary: one plain line, e.g. "CV, 4 roles 2015-2026, BD and partnerships in fintech".
- found: the three things in it that help them most, each under seven words, the way a friend would say it: "Nine years in payments", "340 merchants signed in nine months", "Economics degree, 4.21 out of 5". only what the document states or its dates add up to. [] when there's nothing.

${WIRE_GUIDE}`;

// a file the agents can't read, however often they try: the reason is shown to the applicant as it is
export class Unreadable extends Error {
  constructor(public reason: string) {
    super(`unreadable: ${reason}`);
  }
}

const TEXT_CAP = 200_000; // characters: a CV or transcript is far shorter; a huge text file would only cost tokens

// what the file really is decides how it's read (its bytes, not its name: a "CV.docx" can be an old .doc or a PDF)
export async function toBlocks(bytes: Buffer, mime: string, filename: string): Promise<ContentBlockParam[]> {
  if (bytes.length > MAX_DOC_BYTES) throw new Unreadable("The file is over 10 MB. Upload a smaller copy, or save it as a PDF.");
  const kind = sniffFile(bytes);
  if (kind === "pdf") {
    return [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") }, title: filename }];
  }
  if (kind === "png" || kind === "jpeg" || kind === "gif" || kind === "webp") {
    return [{ type: "image", source: { type: "base64", media_type: `image/${kind}`, data: bytes.toString("base64") } }];
  }
  const lower = filename.toLowerCase();
  if (kind === "zip" && (lower.endsWith(".docx") || mime.includes("wordprocessingml"))) {
    let value: string;
    try {
      ({ value } = await mammoth.extractRawText({ buffer: bytes }));
    } catch {
      throw new Unreadable(unreadableBytesReason("zip", filename, mime));
    }
    if (value.trim().length < 20) throw new Unreadable("There's no text in this Word file. If it's a scan or a picture, upload it as a PDF or a photo instead.");
    return [{ type: "document", source: { type: "text", media_type: "text/plain", data: value.slice(0, TEXT_CAP) }, title: filename }];
  }
  if (kind === "text") {
    let text = bytes.toString("utf8");
    // a "Word" file that's really a web page (Word's "save as web page"): the words, without the markup
    if (/<html|<body|<div|<p[\s>]/i.test(text.slice(0, 5000))) text = text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
    if (text.trim().length < 20) throw new Unreadable("There's no text in this file. " + UPLOAD_INSTEAD);
    return [{ type: "document", source: { type: "text", media_type: "text/plain", data: text.slice(0, TEXT_CAP) }, title: filename }];
  }
  throw new Unreadable(unreadableBytesReason(kind, filename, mime));
}

// the reason a reading failed for good, or null when trying again could work. The model's API refuses a PDF it
// can't open (password-protected or broken) the same way every time.
export function unreadableFrom(e: unknown): string | null {
  if (e instanceof Unreadable) return e.reason;
  const msg = String((e as Error)?.message ?? e);
  if (/pdf/i.test(msg) && /password|encrypt|not valid|invalid pdf|could not (process|be processed)|unable to (process|read)/i.test(msg))
    return "This PDF can't be opened. It may be password-protected or damaged. Remove the password (or print it to a new PDF) and upload that.";
  return null;
}

// marks the document as unreadable and tells the applicant what to upload instead (the CV, which everything waits
// on, also by email and WhatsApp). Nothing is retried and the operator isn't alerted.
export async function markUnreadable(userId: string, doc: { id: string; kind: string; filename: string }, reason: string, notice?: { key: string; href?: string }) {
  const db = admin();
  await db.from("documents").update({ status: "failed", extracted: { error: reason, unreadable: true } }).eq("id", doc.id);
  await logEvent({ userId, actor: "agent:intake", action: "document.unreadable", context: { documentId: doc.id, kind: doc.kind, filename: doc.filename, reason } });
  await notify({
    userId,
    key: notice?.key ?? `doc-unreadable:${doc.kind}:${doc.id}`,
    kind: "setup",
    title: `We couldn't read ${doc.filename}`,
    body: reason,
    href: notice?.href ?? "/documents",
    actionLabel: "Upload a new copy",
    urgent: doc.kind === "cv",
    email: doc.kind === "cv",
  }).catch(() => {});
}

// what a reading leaves behind, whoever read it: the facts on the profile, the lines on the paper's own page, and the
// work that was waiting for it. onlyBlanks: a reading by hand fills what's empty and changes nothing else (lib/desk);
// its facts are already sorted out between a person's papers, so the profile needs no tidying run after it
export async function fileReading(
  userId: string,
  doc: { id: string; kind: string; filename: string },
  output: z.infer<typeof ExtractOut>,
  how: { runId?: string; onlyBlanks?: boolean; by?: string } = {},
): Promise<void> {
  const db = admin();
  const patch = fromWire(output.patch);
  await applyPatch(userId, how.onlyBlanks ? onlyNew(await getProfile(userId), patch) : patch, { actor: "agent:intake", label: `document:${doc.filename}`, agentRunId: how.runId, documentId: doc.id });
  await db
    .from("documents")
    .update({
      status: "extracted",
      extracted: { kind: output.detected_kind, summary: output.summary, issues: output.issues, found: foundIn(output.found, output.patch), read: readIn(output.patch) },
      // uploaded without saying what it is ("let the agents work it out"), or an english letter filed under
      // test scores: file it under what the agent found
      ...((doc.kind === "other" && output.detected_kind !== "other") || (doc.kind === "test_score" && output.detected_kind === "english_letter") ? { kind: output.detected_kind } : {}),
    })
    .eq("id", doc.id);
  await logEvent({
    userId,
    actor: "agent:intake",
    action: "document.extracted",
    agentRunId: how.runId,
    context: { documentId: doc.id, kind: output.detected_kind, issues: output.issues, ...(how.by ? { by: how.by } : {}) },
  });
  // an admission letter uploaded without saying what it is: read it as one (agents/admission)
  if (output.detected_kind === "admission_letter")
    await enqueue({ userId, agent: "admission", task: "read_letter", payload: { documentId: doc.id }, idempotencyKey: `admission-letter:${doc.id}` });
  // a visa document, decision, receipt or booking sent without saying what it is: read it for the move
  if (["visa_document", "visa_decision", "receipt", "booking"].includes(output.detected_kind)) {
    const { routeMoveDocument } = await import("@/lib/document-register");
    await routeMoveDocument(userId, doc.id, output.detected_kind);
  }
  if (!how.onlyBlanks) await scheduleConsolidate(userId);
  // it may complete an application's documents: refresh (or close) those asks
  await refreshDocAsks(userId).catch(() => {});
  // a document is read: with a level and regions on file, that's enough to start the shortlist
  await startShortlist(userId, "document").catch(() => false);
}

export const intake: Record<string, Handler> = {
  "intake.extract": async (job) => {
    const documentId = String(job.payload.documentId);
    const db = admin();
    const { data: doc, error } = await db
      .from("documents")
      .select("id, user_id, kind, filename, storage_path, mime_type")
      .eq("id", documentId)
      .eq("user_id", job.user_id)
      .single();
    if (error || !doc) throw new Error(`document ${documentId} not found`);

    await db.from("documents").update({ status: "extracting" }).eq("id", doc.id);
    try {
      const { data: file, error: ferr } = await db.storage.from("documents").download(doc.storage_path);
      if (ferr || !file) throw new Error(`download failed: ${ferr?.message}`);
      const bytes = Buffer.from(await file.arrayBuffer());

      const current = await getProfile(job.user_id);
      const blocks = await toBlocks(bytes, doc.mime_type ?? "", doc.filename);
      const { output, runId } = await runStructured({
        userId: job.user_id,
        agent: "intake",
        jobId: job.id,
        promptVersion: "extract-v2",
        system: SYSTEM,
        prompt: [
          ...blocks,
          {
            type: "text",
            text: `the applicant labelled this file as: ${doc.kind}.
current profile, for context only (don't repeat what's already there unless the document adds detail):
${JSON.stringify(current)}

extract the facts from the document.`,
          },
        ],
        schema: ExtractOut,
        maxTokens: 12000,
      });

      await fileReading(job.user_id, doc, output, { runId });
      return { kind: output.detected_kind, issues: output.issues.length };
    } catch (e) {
      const reason = unreadableFrom(e);
      if (reason) {
        await markUnreadable(job.user_id, doc, reason);
        return { unreadable: reason };
      }
      const last = job.attempts >= job.max_attempts;
      await db
        .from("documents")
        .update({ status: last ? "failed" : "uploaded", extracted: { error: String(e) } })
        .eq("id", doc.id);
      throw e;
    }
  },
};
