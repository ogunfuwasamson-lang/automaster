import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { drain } from "@/lib/jobs";
import { logEvent } from "@/lib/events";
import { LOCK_SAYS, essayLock } from "@/lib/signed";
import { cutSentences, unmatched } from "@/lib/essay-questions";
import { dropHeld, linesKey } from "@/lib/essay-ask";
import { markReadyForReview } from "@/lib/review-ready";
import { resolve } from "@/lib/notify";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), content: z.string().trim().min(1).max(40000) }),
  z.object({ action: z.literal("revise"), notes: z.string().trim().max(4000).optional() }),
  z.object({ action: z.literal("approve"), version: z.number().int().positive() }),
  // take out the lines we can't find in what they've told us
  z.object({ action: z.literal("cut"), version: z.number().int().positive() }),
  // the school's own question, as they see it in the form: the essay is written again for it
  z.object({ action: z.literal("question"), question: z.string().trim().min(12).max(4000), limit: z.number().int().min(50).max(5000).nullable().optional() }),
]);

// the applicant's own moves on a draft: edit it, ask for a revision, answer the school's own question, or approve it as theirs
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { id } = await ctx.params;
  const uid = auth.user.id;
  const db = admin();
  const { data: art } = await db.from("artifacts").select("id, application_id, title, current_version, applications(status)").eq("id", id).eq("user_id", uid).maybeSingle();
  if (!art) return NextResponse.json({ error: "not found" }, { status: 404 });
  const b = parsed.data;
  // signed (or sent): its essays stay as they were signed. applications/[id]/status reopen_packet unlocks them
  const lock = essayLock((art.applications as unknown as { status: string } | null)?.status ?? "preparing");
  if (lock !== "open") return NextResponse.json({ error: LOCK_SAYS[lock], lock }, { status: 409 });

  if (b.action === "save") {
    const version = (art.current_version ?? 0) + 1;
    const { data: v, error } = await db
      .from("artifact_versions")
      .insert({ artifact_id: id, user_id: uid, version, content: b.content, author: "user", critique: { status: "ready", edited_by_user: true } })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await db.from("artifacts").update({ current_version: version }).eq("id", id);
    // it's theirs now: no draft that was waiting for their answers writes over it, and if it was the last one the
    // application is ready for them to sign
    await dropHeld(uid, id).catch(() => {});
    await resolve(uid, linesKey(id, art.application_id as string)).catch(() => {});
    after(() => markReadyForReview(uid, art.application_id as string, { email: false }).catch(() => false));
    await logEvent({ userId: uid, actor: "user", action: "artifact.edited", applicationId: art.application_id, artifactVersionId: v.id as string, context: { title: art.title, version } });
    // their edit of an agent's draft teaches the writer how they want to sound (only for them)
    if (art.current_version) await enqueue({ userId: uid, agent: "learning", task: "edit", payload: { artifactId: id, from: art.current_version, to: version }, idempotencyKey: `edit:${id}:${version}`, runAt: new Date(Date.now() + 2 * 60_000) }).catch(() => {});
    return NextResponse.json({ ok: true, version });
  }

  if (b.action === "revise" || b.action === "question") {
    await dropHeld(uid, id).catch(() => {}); // it waits for nothing now: they've asked for it
    const { count } = await db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .in("agent", ["writer", "redteam"])
      .in("status", ["queued", "running"])
      .contains("payload", { artifactId: id });
    if (count) return NextResponse.json({ error: "the writer is already on it" }, { status: 409 });
    if (b.action === "question") {
      const { error } = await db.from("artifacts").update({ prompt: b.question, ...(b.limit !== undefined ? { word_limit: b.limit } : {}) }).eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await enqueue({ userId: uid, agent: "writer", task: "draft", payload: { artifactId: id, round: 1, userNotes: art.current_version ? "this is the school's own question, as I see it in the form. answer it: keep what still fits and change the rest." : "" } });
      await logEvent({ userId: uid, actor: "user", action: "artifact.question_given", applicationId: art.application_id, context: { title: art.title } });
      after(() => drain("inline-question", 1).catch(() => {}));
      return NextResponse.json({ ok: true });
    }
    await enqueue({ userId: uid, agent: "writer", task: "draft", payload: { artifactId: id, round: 1, userNotes: b.notes ?? "" } });
    if (b.notes && b.notes.trim().length >= 6) await enqueue({ userId: uid, agent: "learning", task: "notes", payload: { artifactId: id, notes: b.notes } }).catch(() => {});
    await logEvent({ userId: uid, actor: "user", action: "artifact.revision_requested", applicationId: art.application_id, context: { title: art.title, notes: b.notes ?? "" } });
    after(() => drain("inline-revise", 1).catch(() => {}));
    return NextResponse.json({ ok: true });
  }

  // approve: only the latest version, and the approval is the applicant's statement that it's theirs
  if (b.version !== art.current_version) return NextResponse.json({ error: b.action === "cut" ? "the essay has changed: look at the latest version" : "approve the latest version" }, { status: 409 });
  const { data: cur } = await db.from("artifact_versions").select("content, author, critique").eq("artifact_id", id).eq("version", b.version).maybeSingle();
  const c = (cur?.critique ?? null) as { lines?: string[] } | null;
  const claims = unmatched(cur);

  if (b.action === "cut") {
    const cut = cur && claims.length ? cutSentences(cur.content as string, c?.lines?.length ? c.lines : claims) : null;
    if (!cut) return NextResponse.json({ error: claims.length ? "We couldn't take them out cleanly. Change them in the text, then save your edit" : "There's nothing to take out" }, { status: 422 });
    const version = b.version + 1;
    const { error } = await db.from("artifact_versions").insert({ artifact_id: id, user_id: uid, version, content: cut.text, author: "agent:writer", critique: { ...c, status: "ready", strong: false, unsupported_claims: [], lines: [], cut: cut.cut } });
    if (error) return NextResponse.json({ error: "the essay has changed: look at the latest version" }, { status: 409 });
    await db.from("artifacts").update({ current_version: version }).eq("id", id);
    await resolve(uid, linesKey(id, art.application_id as string)).catch(() => {});
    after(() => markReadyForReview(uid, art.application_id as string, { email: false }).catch(() => false));
    await logEvent({ userId: uid, actor: "user", action: "artifact.lines_cut", applicationId: art.application_id, context: { title: art.title, lines: cut.cut.length } });
    return NextResponse.json({ ok: true, version });
  }

  // approving it is their word that all of it is true: a line we can't find in what they've told us is settled first
  if (claims.length) return NextResponse.json({ error: claims.length === 1 ? "One line in it isn't in your profile. Change it or take it out first" : `${claims.length} lines in it aren't in your profile. Change them or take them out first` }, { status: 409 });
  const { error } = await db
    .from("artifact_versions")
    .update({ user_approved_at: new Date().toISOString() })
    .eq("artifact_id", id)
    .eq("version", b.version);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logEvent({ userId: uid, actor: "user", action: "artifact.approved", applicationId: art.application_id, context: { title: art.title, version: b.version } });
  return NextResponse.json({ ok: true });
}
