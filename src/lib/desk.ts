import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { ExtractOut, MAX_DOC_BYTES, fileReading, markUnreadable } from "@/agents/intake";
import { MOVE_KINDS } from "@/lib/document-register";
import { getProfile } from "@/lib/profile-store";
import { logEvent } from "@/lib/events";
import { every, chunks } from "@/lib/paging";

// the reading desk (founder, 28 dec 2026): papers that have waited too long are read by hand, one at a time, and what
// was found is kept by the same code as the intake agent's own reading (agents/intake fileReading). Temporary.
//   - closed unless the settings hold a "reading_desk" row: {"hash": the SHA-256 of a one-time key, "until": a time}.
//     only the key opens it, the key itself is stored nowhere, and taking the row away shuts it at once
//   - it shuts by itself at LAST whatever the row says: 72 hours, then this file goes
//   - it hands over papers still waiting to be read, never a passport or ID, never the papers of someone who has their
//     agents paused, and it writes down every one it opens
//   - it only fills what the profile leaves blank: an answer the applicant gave is never replaced
const KEY = "reading_desk";
const LAST = Date.parse("2026-12-31T19:00:00Z");
const CLOSED_KINDS = new Set(["passport", "admission_letter"]); // passports stay shut; admission letters are read by agents/admission
const HOLD_MS = 6 * 3600_000; // a paper that's out isn't also read by the agents; after this it's theirs again

const sha = (s: string) => createHash("sha256").update(s).digest();

export async function deskOpen(key: string | null, now = Date.now()): Promise<boolean> {
  if (!key || key.length < 40 || now >= LAST) return false;
  const { data } = await admin().from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  try {
    const row = JSON.parse(String(data?.value ?? "null")) as { hash?: string; until?: string } | null;
    const want = Buffer.from(row?.hash ?? "", "hex");
    if (want.length !== 32 || !(now < Date.parse(row?.until ?? ""))) return false;
    return timingSafeEqual(sha(key), want);
  } catch {
    return false;
  }
}

type Doc = { id: string; user_id: string; kind: string; filename: string; storage_path: string; mime_type: string | null };
const COLS = "id, user_id, kind, filename, storage_path, mime_type";

async function pausedAmong(users: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const ids of chunks([...new Set(users)])) {
    const { data, error } = await admin().from("ripcords").select("user_id, scope_kind, scope_value").in("user_id", ids).eq("active", true);
    if (error) throw new Error(error.message);
    for (const c of data ?? []) if (c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === "intake")) out.add(c.user_id as string);
  }
  return out;
}

// what's waiting: a reference, the kind and whose papers belong together. nothing from the papers themselves
export async function waiting(): Promise<{ id: string; kind: string; person: string }[]> {
  const db = admin();
  const docs = await every<Doc>((a, b) => db.from("documents").select(COLS).eq("status", "uploaded").order("id").range(a, b));
  const open = docs.filter((d) => !CLOSED_KINDS.has(d.kind) && !MOVE_KINDS.has(d.kind));
  const paused = await pausedAmong(open.map((d) => d.user_id));
  return open.filter((d) => !paused.has(d.user_id)).map((d) => ({ id: d.id, kind: d.kind, person: sha(d.user_id).toString("hex").slice(0, 10) }));
}

async function theDoc(id: string): Promise<Doc | null> {
  const { data } = await admin().from("documents").select(COLS).eq("id", id).eq("status", "uploaded").maybeSingle();
  const doc = data as Doc | null;
  if (!doc || CLOSED_KINDS.has(doc.kind) || MOVE_KINDS.has(doc.kind)) return null;
  return (await pausedAmong([doc.user_id])).size ? null : doc;
}

const jobsFor = (doc: Doc) =>
  admin().from("jobs").select("id").eq("agent", "intake").eq("task", "extract").eq("user_id", doc.user_id).eq("payload->>documentId", doc.id).eq("status", "queued");

export async function openPaper(id: string) {
  const db = admin();
  const doc = await theDoc(id);
  if (!doc) return null;
  const { data: file, error } = await db.storage.from("documents").download(doc.storage_path);
  if (error || !file) return { id: doc.id, kind: doc.kind, missing: true as const };
  const bytes = Buffer.from(await file.arrayBuffer());
  const { data: jobs } = await jobsFor(doc);
  if (jobs?.length) await db.from("jobs").update({ run_at: new Date(Date.now() + HOLD_MS).toISOString() }).in("id", jobs.map((j) => j.id));
  await logEvent({ userId: doc.user_id, actor: "system", action: "document.opened", context: { documentId: doc.id, kind: doc.kind, by: "reading desk" } });
  const p = await getProfile(doc.user_id);
  return {
    id: doc.id,
    kind: doc.kind,
    ext: doc.filename.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "",
    mime: doc.mime_type,
    // what the profile already says, so nothing is written down twice under two spellings
    have: {
      identity: p.identity,
      level: p.goals.study_level,
      fields: p.goals.fields,
      english: p.english.route,
      education: p.education.map((e) => [e.institution, e.degree, e.field, e.start, e.end, e.grade, e.gpa, e.gpa_scale]),
      work: p.work.map((w) => [w.company, w.role, w.start, w.end]),
      tests: p.tests.map((t) => [t.name, t.status, t.score]),
      stories: p.stories.map((s) => s.title),
      skills: p.skills.length,
    },
    tooBig: bytes.length > MAX_DOC_BYTES,
    data: bytes.toString("base64"),
  };
}

async function finish(doc: Doc, result: Record<string, unknown>) {
  const { data: jobs } = await jobsFor(doc);
  if (jobs?.length) await admin().from("jobs").update({ status: "done", result, finished_at: new Date().toISOString(), last_error: null }).in("id", jobs.map((j) => j.id));
}

export async function keepReading(id: string, raw: unknown): Promise<{ ok: true } | { ok: false; why: string }> {
  const out = ExtractOut.safeParse(raw);
  if (!out.success) return { ok: false, why: out.error.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const doc = await theDoc(id);
  if (!doc) return { ok: false, why: "not waiting" };
  await fileReading(doc.user_id, doc, out.data, { onlyBlanks: true, by: "reading desk" });
  await finish(doc, { kind: out.data.detected_kind, issues: out.data.issues.length, by: "reading desk" });
  return { ok: true };
}

// can't be opened or read: the applicant hears what to send instead, exactly as when the agent can't read one
export async function cannotRead(id: string, reason: string): Promise<boolean> {
  const doc = await theDoc(id);
  if (!doc || reason.length < 20) return false;
  await markUnreadable(doc.user_id, doc, reason);
  await finish(doc, { unreadable: reason, by: "reading desk" });
  return true;
}
