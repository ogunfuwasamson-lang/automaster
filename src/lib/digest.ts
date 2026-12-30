import "server-only";
import { yourTurn } from "@/lib/portal-progress";
import { noteFailure } from "@/lib/caught";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { aiDown } from "@/lib/ai-health";
import { buildDigest, digestText, localHour, PAUSED_NOTE, type Digest } from "@/lib/activity";
import { appUrl, mailAccount, sendAs } from "@/lib/gmail";
import { sendSystem, systemMailReady } from "@/lib/mailer";
import { emailHtml, type Block } from "@/lib/email-layout";
import { loadToday } from "@/lib/today-data";
import { journeyBlock } from "@/lib/email-journey";
import type { JourneyMap } from "@/lib/journey-map";
import { every } from "@/lib/paging";
import { MAIL_AGENT } from "@/lib/mail-batch";
import { plainNote } from "@/lib/plain-note";
import { cleanSchool } from "@/lib/match-rules";

// the daily note in Ivyward's email layout: where they are on the journey, today's one task, then short lists
export function digestHtml(g: Digest, name: string | null, task: { title: string; minutes: number; href: string; why?: string; cta?: string } | null, map?: JourneyMap | null, now = new Date()): string {
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const sec = (title: string, xs: string[]): Block[] =>
    xs.length ? [{ t: "heading", text: title }, { t: "rows", rows: xs.slice(0, 6).map((x) => ({ title: cap(x) })), ...(xs.length > 6 ? { more: `And ${xs.length - 6} more on your dashboard.` } : {}) }] : [];
  const strip = journeyBlock(map);
  const day = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return emailHtml({
    preheader: task ? `Today's task: ${task.title}` : g.headline,
    kicker: day,
    headline: `${name ? `${name.split(" ")[0]}, ` : ""}${g.headline}.`,
    blocks: [
      ...(strip ? [strip] : []),
      ...(g.paused ? ([{ t: "p", text: PAUSED_NOTE }] as Block[]) : []),
      ...(task
        ? ([
            { t: "note", title: `Today's task, about ${task.minutes} minute${task.minutes > 1 ? "s" : ""}`, text: `${task.title}${task.why ? `. ${task.why}` : ""}` },
            { t: "button", label: task.cta || "Do it now", href: `${appUrl()}${task.href}` },
          ] as Block[])
        : []),
      ...sec("Needs you", g.needs_you),
      ...sec("New for you", g.fresh ?? []),
      ...sec("Done since your last email", g.done),
      ...sec("Coming up", g.coming_up),
      { t: "button", label: "Open your dashboard", href: `${appUrl()}/dashboard`, secondary: !!task },
    ],
    footer: "Ivyward AI",
    manageUrl: `${appUrl()}/settings`,
  });
}

const DIGEST_HOUR = 7;

// called by the worker a few times an hour: queue one digest per user at 7am their time (a mail drain sends them:
// lib/mail-batch)
export async function scheduleDigests(now = new Date()) {
  const db = admin();
  const data = await every<{ id: string; timezone: string | null; last_digest_at: string | null }>((a, b) =>
    db.from("profiles").select("id, timezone, last_digest_at").eq("digest_enabled", true).order("id").range(a, b),
  );
  let queued = 0;
  for (const p of data) {
    if (localHour(p.timezone, now) !== DIGEST_HOUR) continue;
    if (p.last_digest_at && now.getTime() - Date.parse(p.last_digest_at) < 20 * 3600_000) continue;
    await enqueue({ userId: p.id, agent: MAIL_AGENT, task: "digest", idempotencyKey: `digest:${p.id}:${now.toISOString().slice(0, 10)}` });
    queued++;
  }
  return queued;
}

export async function makeDigest(userId: string, now = new Date()): Promise<{ digest: Digest; since: string; name: string | null }> {
  const db = admin();
  const { data: prof } = await db.from("profiles").select("full_name, profile, last_digest_at").eq("id", userId).single();
  const since = prof?.last_digest_at ?? new Date(now.getTime() - 86_400_000).toISOString();
  const name = (prof?.profile as { identity?: { full_name?: string } } | null)?.identity?.full_name || prof?.full_name || null;
  const [ev, ap, drafts, apps, mail, runner] = await Promise.all([
    db.from("events").select("actor, action, created_at").eq("user_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(500),
    db.from("approvals").select("title").eq("user_id", userId).eq("status", "pending").limit(20),
    db.from("events").select("context").eq("user_id", userId).eq("action", "artifact.ready_for_user").gte("created_at", since).limit(10),
    db.from("applications").select("status, target_deadline, programs(name, schools(name))").eq("user_id", userId).not("target_deadline", "is", null).in("status", ["shortlisted", "preparing", "ready_for_review", "packet_approved"]).order("target_deadline").limit(20),
    db.from("messages").select("subject, to_email, send_after").eq("user_id", userId).eq("status", "scheduled").limit(10),
    db.from("applications").select("status, runner_status, runner_note, reason:runner_state->>reason, programs(schools(name))").eq("user_id", userId).eq("runner_status", "needs_you").limit(10),
  ]);
  // the morning drop: what the agents found since the last note
  const [freshApps, freshFunding] = await Promise.all([
    db.from("applications").select("target_deadline, programs(name, degree, schools(name))").eq("user_id", userId).gte("created_at", since).in("status", ["shortlisted", "researching", "preparing"]).order("fit_score", { ascending: false, nullsFirst: false }).limit(12),
    db.from("user_funding").select("funding_opportunities(name)").eq("user_id", userId).gte("created_at", since).limit(40),
  ]);
  const digest = buildDigest({
    name,
    since,
    paused: await aiDown().catch(() => false),
    today: now.toISOString().slice(0, 10),
    events: ev.data ?? [],
    pendingApprovals: ap.data ?? [],
    draftsReady: (drafts.data ?? []).map((d) => ({ title: String((d.context as { title?: string })?.title ?? "an essay") })),
    deadlines: (apps.data ?? []).map((a) => {
      const p = a.programs as unknown as { name: string; schools: { name: string } };
      return { school: cleanSchool(p.schools.name), program: p.name, date: a.target_deadline as string, status: a.status as string };
    }),
    scheduledEmails: (mail.data ?? []).map((m) => ({ subject: m.subject ?? "", to: m.to_email, send_after: m.send_after })),
    // only stops whose next step is the applicant's: the ones on our side go to the operator
    runnerNeedsYou: (runner.data ?? [])
      .filter((r) => yourTurn({ status: r.status as string, runnerStatus: r.runner_status as string, reason: (r as { reason?: string | null }).reason ?? null, note: r.runner_note as string | null }))
      .map((r) => ({ school: cleanSchool((r.programs as unknown as { schools: { name: string } }).schools.name), note: plainNote(r.runner_note as string | null) })),
    freshPrograms: ((freshApps.data ?? []) as unknown as { target_deadline: string | null; programs: { name: string; degree: string | null; schools: { name: string } } | null }[])
      .filter((a) => a.programs && a.programs.degree !== "Scholarship")
      .map((a) => ({ school: cleanSchool(a.programs!.schools.name), program: a.programs!.name.split(" (")[0], deadline: a.target_deadline })),
    freshAwards: ((freshFunding.data ?? []) as unknown as { funding_opportunities: { name: string } | null }[]).filter((f) => f.funding_opportunities).map((f) => ({ name: f.funding_opportunities!.name })),
  });
  return { digest, since, name };
}

// the system.digest job: build, store, and email it to the applicant: from their own Gmail if it's connected
// (it lands as a note to self), otherwise from Ivyward through Resend
// a digest is at most daily: after a long pause the queue can hold one per missed day, and each would go out
const MIN_GAP_MS = 20 * 3600_000;

export async function runDigest(userId: string) {
  const db = admin();
  const now = new Date();
  const { data: last } = await db.from("profiles").select("last_digest_at").eq("id", userId).maybeSingle();
  if (last?.last_digest_at && now.getTime() - Date.parse(last.last_digest_at) < MIN_GAP_MS) return { headline: null, via: null, skipped: "sent in the last 20 hours" };
  const { digest, since, name } = await makeDigest(userId, now);
  // the one small thing for today (lib/today), the same as the dashboard's card
  const today = await loadToday(userId).catch(() => null);
  const task = today?.task ?? null;
  let via: string | null = null;
  if (!digest.empty) {
    const subject = `Ivyward: ${digest.headline}`;
    const body = digestText(digest, appUrl(), name, task);
    // Ivyward's own email first (it can carry the designed layout); the applicant's Gmail as a note to self if not
    if (systemMailReady()) {
      const { data } = await db.auth.admin.getUserById(userId);
      const to = data.user?.email;
      if (to) {
        try {
          await sendSystem({ to, subject, text: body, html: digestHtml(digest, name, task, today?.map, now), unsubscribeUrl: `${appUrl()}/settings`, tag: "digest" });
          via = "resend";
        } catch (e) {
          await noteFailure("digestEmail", e);
          via = null;
        }
      }
    }
    const acct = !via ? await mailAccount(userId) : null;
    if (acct?.status === "active") {
      try {
        await sendAs(userId, { to: acct.email, subject, body, fromName: "Ivyward" });
        via = "gmail";
      } catch {
        via = null;
      }
    }
    if (!via && systemMailReady()) {
      const { data } = await db.auth.admin.getUserById(userId);
      const to = data.user?.email;
      if (to) {
        try {
          await sendSystem({ to, subject, text: body, html: digestHtml(digest, name, task, today?.map, now), unsubscribeUrl: `${appUrl()}/settings`, tag: "digest" });
          via = "resend";
        } catch (e) {
          await noteFailure("digestEmail", e);
          via = null;
        }
      }
    }
  }
  await db.from("digests").insert({ user_id: userId, period_start: since, period_end: now.toISOString(), content: digest, sent_via: via });
  await db.from("profiles").update({ last_digest_at: now.toISOString() }).eq("id", userId);
  return { headline: digest.headline, via };
}
