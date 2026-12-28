import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/jobs";
import { releaseHeld } from "@/lib/credit";
import { logEvent } from "@/lib/events";
import { resumeAfterProfileChange } from "@/lib/requeue";
import { chunks, every } from "@/lib/paging";
import { resolve } from "@/lib/notify";
import { qualifyAccount } from "@/lib/creators";
import { unreadableReason } from "@/lib/readable-file";

export const MOVE_KINDS = new Set(["visa_document", "visa_decision", "receipt", "booking"]);

// jobs run oldest run_at first: this is the front of the line
const FRONT = new Date("2000-01-01T00:00:00Z");

// a visa decision is read by the visa agent (a refusal gets a plan, a grant moves on to travel); the other proofs
// by the planner (agents/planner proof)
export async function routeMoveDocument(uid: string, documentId: string, kind: string, runAt?: Date) {
  if (kind === "visa_decision") await enqueue({ userId: uid, agent: "visa", task: "refusal", payload: { documentId }, idempotencyKey: `visa-decision:${documentId}`, runAt });
  else await enqueue({ userId: uid, agent: "planner", task: "proof", payload: { documentId, kind }, idempotencyKey: `proof:${documentId}`, runAt });
}

// a file now in the applicant's storage becomes a document the agents read: from the website's uploader
// (api/documents) and from WhatsApp (lib/whatsapp-onboard). an admission letter is read for the offer, anything else
// for profile facts (agents/intake, which also files an unlabelled one under what it turns out to be)
export async function registerDocument(
  uid: string,
  d: { id: string; kind: string; filename: string; storagePath: string; mime: string; applicationId?: string },
  via: "web" | "whatsapp" = "web",
): Promise<{ ok: true } | { ok: false; error: string }> {
  // a PowerPoint, a spreadsheet, an old .doc: the agents can't read it, so it isn't filed (the uploader checks this
  // before uploading; this catches anything that skips it)
  const why = unreadableReason(d.filename, d.mime);
  if (why) return { ok: false, error: why };
  const db = admin();
  const { error } = await db.from("documents").insert({ id: d.id, user_id: uid, kind: d.kind, filename: d.filename, storage_path: d.storagePath, mime_type: d.mime });
  if (error) return { ok: false, error: error.message };
  await logEvent({ userId: uid, actor: "user", action: "document.uploaded", ...(via === "whatsapp" ? { channel: "whatsapp" } : {}), context: { documentId: d.id, kind: d.kind, filename: d.filename } });
  // reading it goes to the front of the queue (jobs run oldest run_at first): the applicant is waiting on it, and
  // behind a backlog a CV sent on WhatsApp waited five hours to be read (1 dec 2026)
  if (d.kind === "admission_letter")
    await enqueue({ userId: uid, agent: "admission", task: "read_letter", payload: { documentId: d.id, applicationId: d.applicationId }, idempotencyKey: `admission-letter:${d.id}`, runAt: FRONT });
  // the move's proofs: read for what they show (a payment, a booking, the visa document or decision), not for profile facts
  else if (MOVE_KINDS.has(d.kind)) await routeMoveDocument(uid, d.id, d.kind, FRONT);
  else await enqueue({ userId: uid, agent: "intake", task: "extract", payload: { documentId: d.id }, idempotencyKey: `extract:${d.id}`, runAt: FRONT });
  await releaseHeld(uid).catch(() => {}); // a serious account now: work held for starters goes
  // a new document can be exactly what a stopped submission was waiting for
  await resumeAfterProfileChange(uid, `document:${d.kind}`).catch(() => 0);
  await resolve(uid, `setup:${d.kind}`).catch(() => {});
  // a new copy answers "we couldn't read that file" for the same kind (or for one they hadn't labelled)
  await resolve(uid, new RegExp(`^doc-unreadable:(other|${d.kind}):`)).catch(() => {});
  // a CV can be the last step for an account a creator brought in (lib/creators)
  if (d.kind === "cv") await qualifyAccount(uid).catch(() => false);
  return { ok: true };
}

// the safety net for papers, once an hour (api/worker): a file that says it's waiting to be read, with no job to read it,
// joins the line again. a pause can take its job out (lib/requeue), and then it would wait for ever. at most once a day
// for one paper; one that can't be read is marked so by the agent and isn't asked for again, and nobody's is while they
// have the agents paused. not the admission letters and the move's papers: other agents read those
export async function sweepUnread(now = new Date()): Promise<number> {
  const db = admin();
  const anHourAgo = new Date(now.getTime() - 3600_000).toISOString();
  const [docs, open] = await Promise.all([
    every<{ id: string; user_id: string; kind: string }>((a, b) => db.from("documents").select("id, user_id, kind").eq("status", "uploaded").lt("created_at", anHourAgo).order("id").range(a, b)),
    every<{ id: string; payload: unknown }>((a, b) => db.from("jobs").select("id, payload").eq("agent", "intake").eq("task", "extract").in("status", ["queued", "running"]).order("id").range(a, b)),
  ]);
  const inLine = new Set(open.map((j) => (j.payload as { documentId?: string } | null)?.documentId));
  const lost = docs.filter((d) => !inLine.has(d.id) && d.kind !== "admission_letter" && !MOVE_KINDS.has(d.kind));
  const paused = new Set<string>();
  for (const ids of chunks([...new Set(lost.map((d) => d.user_id))])) {
    const { data, error } = await db.from("ripcords").select("user_id, scope_kind, scope_value").in("user_id", ids).eq("active", true);
    if (error) throw new Error(error.message);
    for (const c of data ?? []) if (c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === "intake")) paused.add(c.user_id as string);
  }
  let n = 0;
  for (const d of lost) {
    if (paused.has(d.user_id)) continue;
    const id = await enqueue({ userId: d.user_id, agent: "intake", task: "extract", payload: { documentId: d.id }, idempotencyKey: `extract:${d.id}:${now.toISOString().slice(0, 10)}`, runAt: FRONT });
    if (id) n++;
  }
  return n;
}
