import "server-only";
import { createHash } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { textPdf } from "@/lib/pdf";
import { ATTESTATION } from "@/lib/attest";
import { approvePacket, askForChrome, NON_ESSAY } from "@/lib/approve-packet";
import { sendButtons, sendDocument, sendList, sendText } from "@/lib/whatsapp";
import { signOfferText } from "@/lib/whatsapp-rules";
import { counted } from "@/lib/caught";
import { dropHeld } from "@/lib/essay-ask";

// reading and signing a written application in WhatsApp (founder, 30 nov 2026: 7 applications sat written and
// unsigned, because signing meant reading a long page on a phone and being signed in on the website). the whole
// application arrives as one PDF with two buttons: Sign (the attestation, lib/attest, over every piece as it is) or
// Change something (a note to the writer, who sends a new version back here).

const db = () => admin();

type Piece = { id: string; kind: string; title: string; content: string; version: number; at: string | null };
type Ready = { id: string; status: string; target_deadline: string | null; school: string; program: string; pieces: Piece[] };

async function load(userId: string, appId: string): Promise<Ready | null> {
  const { data } = await db()
    .from("applications")
    .select("id, status, target_deadline, programs(name, schools(name)), artifacts(id, kind, title, current_version, artifact_versions(version, content, created_at))")
    .eq("id", appId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  const p = data.programs as unknown as { name: string; schools: { name: string } };
  const arts = (data.artifacts ?? []) as unknown as { id: string; kind: string; title: string; current_version: number; artifact_versions: { version: number; content: string; created_at: string | null }[] }[];
  const pieces = arts
    .filter((a) => !NON_ESSAY.has(a.kind))
    .map((a) => {
      const v = a.artifact_versions.find((x) => x.version === a.current_version);
      return { id: a.id, kind: a.kind, title: a.title, content: v?.content ?? "", version: a.current_version, at: v?.created_at ?? null };
    })
    .filter((x) => x.content.trim());
  return { id: data.id as string, status: data.status as string, target_deadline: (data.target_deadline as string | null) ?? null, school: p.schools.name, program: p.name, pieces };
}

// which text the Sign button is about: a tap signs what was in that PDF, never something written since
export const packetMark = (pieces: { id: string; version: number }[]) =>
  createHash("sha256")
    .update(pieces.map((x) => `${x.id}:${x.version}`).sort().join("|"))
    .digest("hex")
    .slice(0, 12);

const words = (t: string) => (t.match(/\S+/g) ?? []).length;

// the application on paper: each piece as it stands, then what signing means, word for word
export function packetPdf(r: Ready): Buffer {
  const out = [`${r.school}`, r.program, ""];
  if (r.target_deadline) out.push(`Deadline: ${r.target_deadline}`, "");
  for (const x of r.pieces) out.push("", x.title.toUpperCase(), "", x.content);
  out.push("", "WHAT SIGNING MEANS", "", ATTESTATION);
  return textPdf("Your application, to read before you sign", out.join("\n"));
}

// sends the PDF and the two buttons. false when there's nothing to offer (not ready, no pieces)
export async function offerSign(userId: string, phone: string, appId: string): Promise<boolean> {
  const r = await load(userId, appId);
  if (!r || r.status !== "ready_for_review" || !r.pieces.length) return false;
  const file = `${r.school} application`.replace(/[^\w .-]+/g, "").slice(0, 60) + ".pdf";
  await sendDocument(phone, packetPdf(r), file, `${r.school}: ${r.program}`);
  const daysLeft = r.target_deadline ? Math.ceil((Date.parse(r.target_deadline) - Date.now()) / 86_400_000) : null;
  const body = signOfferText({ school: r.school, program: r.program, pieces: r.pieces.length, words: r.pieces.reduce((n, x) => n + words(x.content), 0), deadline: r.target_deadline, daysLeft });
  await sendButtons(phone, body, [
    { id: `sign:${appId}:${packetMark(r.pieces)}`, title: "Sign" },
    { id: `change:${appId}`, title: "Change something" },
  ]);
  await logEvent({ userId, actor: "agent:whatsapp", action: "whatsapp.sign_offered", applicationId: appId, channel: "whatsapp" }).catch(() => "");
  return true;
}

// a new version after their changes: the review notice already exists, so it isn't mirrored again (lib/notify);
// the new PDF comes here while the 24 hours are open
export async function offerIfOpen(userId: string, appId: string): Promise<boolean> {
  const { data: c } = await db().from("whatsapp_contacts").select("phone, status, last_inbound_at").eq("user_id", userId).maybeSingle();
  if (!c?.phone || c.status !== "active" || !c.last_inbound_at || Date.now() - Date.parse(c.last_inbound_at as string) > 23.5 * 3600_000) return false;
  return offerSign(userId, c.phone as string, appId);
}

// the oldest written application they haven't been offered here in the last two days (they wrote to us, so the
// 24 hours are open: the template that brought them back couldn't carry the PDF)
export async function pendingOffer(userId: string): Promise<string | null> {
  const { data: ready } = await db().from("applications").select("id").eq("user_id", userId).eq("status", "ready_for_review").order("target_deadline", { ascending: true, nullsFirst: false }).limit(5);
  if (!ready?.length) return null;
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const { data: offered } = await db().from("events").select("application_id").eq("user_id", userId).eq("action", "whatsapp.sign_offered").gte("created_at", since);
  const done = new Set((offered ?? []).map((e) => e.application_id as string));
  return (ready.find((a) => !done.has(a.id as string))?.id as string) ?? null;
}

// buttons sent before they carried a mark (22 dec 2026): still good if nothing was written after the last PDF went out
async function sameAsOffered(userId: string, appId: string, pieces: Piece[]): Promise<boolean> {
  const { data } = await db().from("events").select("created_at").eq("user_id", userId).eq("application_id", appId).eq("action", "whatsapp.sign_offered").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return false;
  return pieces.every((x) => !!x.at && x.at <= (data.created_at as string));
}

// the Sign button
export async function signHere(userId: string, phone: string, tapped: string): Promise<string> {
  const [appId, mark] = tapped.split(":");
  const r = await load(userId, appId);
  if (!r) {
    await sendText(phone, "I can't find that application. Type *status* to see where yours stand.");
    return "not found";
  }
  if (r.status === "packet_approved" || r.status === "submitted") {
    await sendText(phone, `Your ${r.school} application is already signed.`);
    return "already";
  }
  // a button from an earlier PDF: the text has changed since. they get the new one to read; nothing is signed
  if (r.status === "ready_for_review" && !(mark ? mark === packetMark(r.pieces) : await sameAsOffered(userId, appId, r.pieces))) {
    await sendText(phone, `Your ${r.school} application has changed since I sent you that PDF, so I haven't signed it. Here's the latest one to read.`);
    await offerSign(userId, phone, appId);
    return "changed since: sent again";
  }
  const res = await approvePacket(userId, appId, { via: "whatsapp", approveEssays: true });
  if (!res.ok) {
    await sendText(
      phone,
      res.closed
        ? `I haven't signed this one: ${res.closed.line} Reply *link* to open it and choose ${res.closed.later ? "the next start, or tell us the school still takes applications" : "what to do"}.`
        : res.missing?.length
          ? `One thing before you sign: ${res.error}. Reply *link*, add ${res.missing.length === 1 ? "it" : "them"} on the application page and sign there. You only do this once.`
          : `I couldn't sign it here (${res.error}). Reply *link* and sign it on the website instead.`,
    );
    return `error: ${res.error}`;
  }
  await sendText(phone, `Signed. The agents are taking your ${r.school} application to the school's application form now. I'll tell you here when it's submitted, or if the form needs you.`);
  await askForChrome(userId, appId).catch(counted("whatsappSend", undefined));
  return "signed";
}

// Change something: what they'd change, in their words, goes to the writer
export async function askWhatToChange(phone: string, school: string | null): Promise<void> {
  await sendText(phone, `What should change${school ? ` in your ${school} application` : ""}? Write it in one message, for example: "Mention my volunteering at the clinic" or "Make the opening shorter".`);
}

// their note: one piece gets it straight away; with several, they pick which (or all)
export async function takeChanges(userId: string, phone: string, appId: string, notes: string): Promise<{ status: string; pick?: boolean }> {
  const r = await load(userId, appId);
  if (!r || !r.pieces.length) {
    await sendText(phone, "I can't find that application any more. Type *status* to see where yours stand.");
    return { status: "not found" };
  }
  if (r.pieces.length === 1) return { status: await revise(userId, phone, r, [r.pieces[0].id], notes) };
  await sendList(
    phone,
    "Which piece should change?",
    "Choose",
    [...r.pieces.slice(0, 9).map((x) => ({ id: `rev:${appId}:${x.id}`, title: x.title.slice(0, 24), description: `${words(x.content)} words` })), { id: `rev:${appId}:all`, title: "All of them" }],
  );
  return { status: "asked which", pick: true };
}

export async function reviseChosen(userId: string, phone: string, appId: string, which: string, notes: string): Promise<string> {
  const r = await load(userId, appId);
  if (!r) return "not found";
  const ids = which === "all" ? r.pieces.map((x) => x.id) : r.pieces.filter((x) => x.id === which).map((x) => x.id);
  if (!ids.length) return "no such piece";
  return revise(userId, phone, r, ids, notes);
}

async function revise(userId: string, phone: string, r: Ready, ids: string[], notes: string): Promise<string> {
  let n = 0;
  for (const artifactId of ids) {
    await dropHeld(userId, artifactId).catch(counted("whatsappSend", undefined)); // a draft waiting for an answer gives way
    const { count } = await db().from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).in("agent", ["writer", "redteam"]).in("status", ["queued", "running"]).contains("payload", { artifactId });
    if (count) continue;
    await enqueue({ userId, agent: "writer", task: "draft", payload: { artifactId, round: 1, userNotes: notes } });
    if (notes.trim().length >= 6) await enqueue({ userId, agent: "learning", task: "notes", payload: { artifactId, notes } }).catch(counted("whatsappSend", undefined));
    n++;
  }
  // back to the writers: when they're done it's ready again, and the new version comes back here (lib/review-ready)
  await db().from("applications").update({ status: "preparing" }).eq("id", r.id).eq("status", "ready_for_review");
  await logEvent({ userId, actor: "user", action: "artifact.revision_requested", applicationId: r.id, channel: "whatsapp", context: { notes, pieces: ids.length } }).catch(() => "");
  await sendText(phone, n ? `Got it. The writer is changing ${ids.length === 1 ? "it" : `${ids.length} pieces`} now. I'll send you the new version here to read and sign.` : "The writer is already working on it. I'll send you the new version here to read and sign.");
  return n ? "revising" : "already revising";
}
