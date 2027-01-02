import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { noEssays } from "@/lib/no-essays";
import { dueBucket, essaysReady, isoWeek, NOT_AN_ESSAY, waitingSummary, type PieceState } from "@/lib/writing";
import { chunks, every } from "@/lib/paging";

// the writing agents are done with an application: say so. the status moves to "ready for you" (it used to stay
// on "agents are preparing it" forever) and the applicant gets a notice and one email with the deadline.
// returns true when it moved.
export async function markReadyForReview(userId: string, applicationId: string, opts: { email?: boolean; job?: string } = {}): Promise<boolean> {
  const db = admin();
  const { data: app } = await db.from("applications").select("id, status, target_deadline, program_id, programs(name, schools(name))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (!app || app.status !== "preparing") return false;
  const { data: arts } = await db.from("artifacts").select("kind, current_version, artifact_versions(version, author, critique)").eq("application_id", applicationId);
  const pieces: PieceState[] = (arts ?? []).map((a) => ({
    kind: a.kind as string,
    current_version: (a.current_version as number) ?? 0,
    versions: ((a.artifact_versions ?? []) as { version: number; author: string | null; critique: { status?: string } | null }[]).map((v) => ({ version: v.version, author: v.author, status: v.critique?.status ?? null })),
  }));
  // true, and not as strong as it could be: said with the rest, so they know before they read (lib/essay-questions)
  const weak = (arts ?? []).filter((a) => ((a.artifact_versions ?? []) as { version: number; critique: { strong?: boolean } | null }[]).find((v) => v.version === a.current_version)?.critique?.strong === false).length;
  // a school that asks for no essays is ready as soon as its plan is
  const none = pieces.some((x) => !NOT_AN_ESSAY.has(x.kind)) ? null : await noEssays(applicationId, opts.job);
  if (!none && !essaysReady(pieces)) return false;
  const { data: moved } = await db.from("applications").update({ status: "ready_for_review" }).eq("id", applicationId).eq("status", "preparing").select("id");
  if (!moved?.length) return false;
  // ready again after changes they asked for: the notice below already exists, so WhatsApp gets the new version here
  const { count: before } = await db.from("events").select("id", { count: "exact", head: true }).eq("application_id", applicationId).eq("action", "application.ready_for_review");
  const p = app.programs as unknown as { name: string; schools: { name: string } };
  const days = app.target_deadline ? Math.ceil((Date.parse(app.target_deadline as string) - Date.now()) / 86_400_000) : null;
  await notify({
    userId,
    key: `review:${applicationId}`,
    kind: "reminder",
    urgent: true,
    title: none ? `${p.schools.name}: ready for you to sign` : `${p.schools.name}: your application is ready for your review`,
    body: `${
      none === "none"
        ? `${p.schools.name} asks for no essays for ${p.name}. Check what goes with your application, then sign so the agents can submit.`
        : none
          ? `Your agents found nothing to write for ${p.name}, but couldn't confirm it. Look at the school's application page: if it asks for no essay, sign and the agents submit it. If it does ask for one, tell your agents first.`
          : `The essays for ${p.name} are written, and every claim in them is in your profile.${weak ? ` ${weak === 1 ? "One of them" : `${weak} of them`} could be stronger, and we show you how.` : ""} Read them, make them yours, then approve and sign so the agents can submit.`
    }${days != null && days >= 0 ? ` Deadline: ${app.target_deadline} (${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} left`}).` : ""}`,
    href: `/applications/${applicationId}`,
    actionLabel: "Review and sign",
    email: opts.email !== false,
  }).catch(() => {});
  await logEvent({ userId, actor: "system", action: "application.ready_for_review", applicationId, programId: app.program_id as string, context: { deadline: app.target_deadline, days_left: days } });
  if (before) await import("@/lib/whatsapp-sign").then((w) => w.offerIfOpen(userId, applicationId)).catch(() => false);
  return true;
}

// applications waiting on the applicant with a deadline close by: one reminder a week out, three days out and the
// day before. called every few minutes; the notice key makes each one go out once
export async function nudgeReviews(): Promise<number> {
  const db = admin();
  const today = new Date().toISOString().slice(0, 10);
  const week = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const { data } = await db.from("applications").select("id, user_id, target_deadline, programs(name, schools(name))").eq("status", "ready_for_review").gte("target_deadline", today).lte("target_deadline", week).limit(300);
  let n = 0;
  for (const a of data ?? []) {
    const days = Math.ceil((Date.parse(a.target_deadline as string) - Date.now()) / 86_400_000);
    const bucket = dueBucket(days);
    if (!bucket) continue;
    const p = a.programs as unknown as { name: string; schools: { name: string } };
    await notify({
      userId: a.user_id as string,
      key: `review-due:${a.id}:${bucket}`,
      kind: "reminder",
      urgent: true,
      title: `${p.schools.name} closes ${days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}: it's waiting for your sign-off`,
      body: `Everything for ${p.name} is ready. Read it and sign, and the agents submit it before ${a.target_deadline}.`,
      href: `/applications/${a.id}`,
      actionLabel: "Review and sign",
      email: true,
    }).catch(() => {});
    n++;
  }
  return n;
}

// finished applications nobody has come back to: one reminder a week per applicant, covering all of them (not one
// email per application). the deadline reminders above are separate and keep their own timing
export async function nudgeWaiting(now = new Date()): Promise<number> {
  const db = admin();
  const data = await every<{ id: string; user_id: string; target_deadline: string | null; programs: unknown }>((a, b) => db.from("applications").select("id, user_id, target_deadline, programs(schools(name))").eq("status", "ready_for_review").order("id").range(a, b));
  if (!data.length) return 0;
  // 200 people a request, every notice (review R3, R5)
  const notices: { user_id: string; dedupe_key: string; created_at: string }[] = [];
  for (const ids of chunks([...new Set(data.map((a) => a.user_id as string))])) {
    notices.push(...(await every<{ id: string; user_id: string; dedupe_key: string; created_at: string }>((a, b) => db.from("notifications").select("id, user_id, dedupe_key, created_at").like("dedupe_key", "review:%").in("user_id", ids).order("id").range(a, b))));
  }
  const since = new Map(notices.map((n) => [`${n.user_id}:${n.dedupe_key.slice(7)}`, n.created_at]));
  const by = new Map<string, { school: string; readySince: string; deadline: string | null }[]>();
  for (const a of data) {
    const readySince = since.get(`${a.user_id}:${a.id}`);
    if (!readySince) continue;
    const school = (a.programs as unknown as { schools: { name: string } } | null)?.schools?.name ?? "Your application";
    by.set(a.user_id as string, [...(by.get(a.user_id as string) ?? []), { school, readySince, deadline: (a.target_deadline as string | null) ?? null }]);
  }
  let n = 0;
  for (const [userId, apps] of by) {
    const s = waitingSummary(apps, now);
    if (!s) continue;
    await notify({ userId, key: `review-waiting:${isoWeek(now)}`, kind: "reminder", title: s.title, body: s.body, href: "/applications", actionLabel: "Review and sign", email: true }).catch(() => {});
    n++;
  }
  return n;
}

// applications whose school asks for no essays, still waiting on a plan that finished. planning hands them over itself
// (agents/writer); this finds the ones from before it did, and any it missed. not one whose date has passed
export async function readyWithoutEssays(today = new Date().toISOString().slice(0, 10)): Promise<number> {
  const rows = await every<{ id: string; user_id: string; target_deadline: string | null; artifacts: { kind: string; current_version: number }[] | null }>((a, b) =>
    admin().from("applications").select("id, user_id, target_deadline, artifacts(kind, current_version)").eq("status", "preparing").order("id").range(a, b),
  );
  let n = 0;
  for (const r of rows) {
    const arts = r.artifacts ?? [];
    if (arts.some((x) => !NOT_AN_ESSAY.has(x.kind)) || !arts.some((x) => x.kind === "strategy" && x.current_version > 0)) continue;
    if (r.target_deadline && r.target_deadline < today) continue;
    if (await markReadyForReview(r.user_id, r.id).catch(() => false)) n++;
  }
  return n;
}
