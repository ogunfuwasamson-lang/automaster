import "server-only";
import { admin } from "@/lib/supabase/admin";
import { CHANCE_COLUMNS, chanceOf, factsOf } from "@/lib/chance";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { getProfile } from "@/lib/profile-store";
import { searchFields } from "@/lib/profile";
import { PORTAL_DETAIL_FIELDS, type PortalDetails } from "@/lib/portal-fields";
import { notify, resolve } from "@/lib/notify";
import { checkLimit } from "@/lib/limits";
import { canReadMail } from "@/lib/gmail";
import { queueInstantMatches } from "@/lib/matches";
import { isLocked, placeLibraryShortlist } from "@/lib/free-tier";
import { awardsNow } from "@/lib/match-round";
import { searchesForUser } from "@/lib/credit";
import { holdApplication, lowCreditNotice, releaseApplication } from "@/lib/wallet";
import { rewardOnIntake } from "@/lib/referrals";
import { closedNow } from "@/lib/deadline-check";
import { askForChromeFirst } from "@/lib/chrome-first";

// a new applicant's first shortlist goes to the front of the queue (jobs run oldest first), so they see programmes
// in their first session instead of waiting behind everyone's background work
const FIRST = new Date("2000-01-01T00:00:00Z");

// after setup (the interview wraps up, the form details are saved, or the applicant leaves setup), the agents start
// on their own: the shortlist begins if it hasn't, and anything the agents still need from the applicant becomes a
// notification instead of a silent blank. safe to call any number of times.
export async function kickoff(userId: string, source: string): Promise<{ shortlist: boolean; missing: string[] }> {
  const db = admin();
  const [profile, { data: row }, { data: docs }, { count: apps }, { count: runs }] = await Promise.all([
    getProfile(userId),
    db.from("profiles").select("portal_details").eq("id", userId).single(),
    db.from("documents").select("kind").eq("user_id", userId),
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("agent", "recon").eq("task", "discover").in("status", ["queued", "running", "done"]),
  ]);

  const missing: string[] = [];
  const kinds = new Set((docs ?? []).map((d) => d.kind as string));
  const regions = profile.preferences.regions ?? [];
  const details = (row?.portal_details ?? {}) as PortalDetails;
  const blank = PORTAL_DETAIL_FIELDS.filter((f) => f.required && !details[f.key]);
  const quickLeft = await import("@/lib/cards").then((m) => m.cardState(userId).then((c) => c.left)).catch(() => 0);
  const [{ data: mail }, { count: inProgress }] = await Promise.all([
    db.from("mail_accounts").select("status").eq("user_id", userId).maybeSingle(),
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId).in("status", ["preparing", "ready_for_review", "packet_approved"]),
  ]);

  // what the agents still need, most important first. only the first one is asked for: six asks at once read as a
  // wall of chores and most people left (nov 2026: 14 open "connect gmail", 9 open interview asks, nobody submitting).
  // gmail is asked for only once an application is being prepared, which is when a portal's emails start to matter.
  type Ask = Parameters<typeof notify>[0];
  const asks: { id: string; need: boolean; ask: Omit<Ask, "userId" | "key" | "kind"> }[] = [
    { id: "goals", need: !profile.goals.study_level || !regions.length, ask: { urgent: true, title: "Tell the agents what and where to study", body: "Pick your degree level and the regions to search. The shortlist can't start without them.", href: "/onboarding?step=1", actionLabel: "Finish setup" } },
    { id: "cv", need: !kinds.has("cv"), ask: { title: "Add your CV", body: "One upload: the agents build most of your profile and your forms from it, so there's less to type.", href: "/documents", actionLabel: "Upload CV" } },
    { id: "details", need: blank.length > 0, ask: { urgent: true, title: "Fill in your form details", body: `Every application form asks for these: ${blank.map((f) => f.label).join(", ")}.`, href: "/profile?tab=details&setup=1", actionLabel: "Fill in details" } },
    { id: "transcript", need: !kinds.has("transcript"), ask: { title: "Add your transcript", body: "Almost every application asks for it, and agents read your grades and courses from it.", href: "/documents", actionLabel: "Upload transcript" } },
    {
      id: "degree_certificate",
      need: !kinds.has("degree_certificate") && !kinds.has("degree_cert"),
      ask:
        profile.goals.study_level === "undergraduate"
          ? { title: "Add your school-leaving certificate", body: "WAEC, NECO, A-levels or your national exam results: schools check them against their entry requirements. Predicted grades work until results are out.", href: "/documents", actionLabel: "Upload certificate" }
          : { title: "Add your degree certificate", body: "Some forms won't accept the application without proof you finished. Still studying? A letter from your university with your expected finish date works for now.", href: "/documents", actionLabel: "Upload certificate" },
    },
    { id: "gmail", need: mail?.status !== "active" && !!inProgress, ask: { urgent: true, title: "Connect Gmail so applications don't wait on you", body: "Schools email a code or a link while the agents create your accounts. With Gmail connected the agents read them and carry on. No Gmail? Paste a school's email in Messages and they'll do the same.", href: "/settings", actionLabel: "Connect Gmail" } },
    // the form questions are quick cards now (lib/cards): the reminder counts those and opens them in the chat panel
    { id: "interview", need: quickLeft > 0, ask: { title: `${quickLeft} quick question${quickLeft === 1 ? "" : "s"} left for your forms`, body: "Tap through them: every application form fills from your answers. A few minutes, and most need no typing.", href: "/dashboard?chat=open", actionLabel: "Answer them" } },
  ];
  let asked = false;
  for (const a of asks) {
    if (a.need) missing.push(a.id);
    if (a.need && !asked) {
      asked = true;
      await notify({ userId, key: `setup:${a.id}`, kind: "setup", ...a.ask });
    } else await resolve(userId, `setup:${a.id}`);
  }

  // an account made through a creator's link counts for them once it has a CV and the basic profile (lib/creators)
  await import("@/lib/creators").then((m) => m.qualifyAccount(userId)).catch(() => false);

  // a friend who invited them earns their reward once setup is done (lib/referrals)
  if (profile.goals.study_level && regions.length && ((profile.goals.fields ?? []).length || kinds.size)) await rewardOnIntake(userId).catch(() => {});

  // the shortlist: once, as soon as the agents know what and where
  let shortlist = false;
  // free, or a credit earned through an invite: a shortlist from the checked library (no model call, lib/free-tier),
  // and with the credit the agents check it against the applicant's record
  if (profile.goals.study_level && regions.length && !apps && !runs && !(await searchesForUser(userId))) {
    const placed = await placeLibraryShortlist(userId, source);
    shortlist = placed > 0;
    if (shortlist && !(await isLocked(userId))) await queueInstantMatches(userId).catch(() => 0);
    if (await welcomeSearch(userId, placed, searchFields(profile))) shortlist = true;
  } else if (profile.goals.study_level && regions.length && !apps && !runs) {
    await enqueue({ userId, agent: "recon", task: "discover", idempotencyKey: `kickoff-discover:${userId}`, runAt: FIRST });
    const instant = await queueInstantMatches(userId).catch(() => 0);
    await logEvent({ userId, actor: "system", action: "recon.requested", context: { source, instant } });
    shortlist = true;
  }
  await logEvent({ userId, actor: "system", action: "setup.kickoff", context: { source, missing, shortlist } });
  return { shortlist, missing };
}

// the checked library has fewer than 3 programmes in the field they named: their credits (the 5 every new account
// gets) pay for the agents to find and check enough to make 5 with what the library placed, a credit each (founder's
// call, 25 nov 2026). an HR applicant got nothing from the library because it had no HR programmes. what's found
// joins the library too.
const WELCOME_SEARCH_BELOW = 3;
const WELCOME_SHORTLIST = 5;
async function welcomeSearch(userId: string, placed: number, fields: string[] | null | undefined): Promise<boolean> {
  if (placed >= WELCOME_SEARCH_BELOW || !(fields ?? []).length) return false;
  if (await isLocked(userId)) return false; // no credits: the search waits for some
  await enqueue({ userId, agent: "recon", task: "discover", payload: { max: WELCOME_SHORTLIST - placed }, idempotencyKey: `kickoff-discover:${userId}`, runAt: FIRST });
  await logEvent({ userId, actor: "system", action: "recon.requested", context: { welcome: true, library: placed } }).catch(() => {});
  return true;
}

// called after each recon job: when the last one finishes, the shortlist is ready
export async function shortlistFinished(userId: string): Promise<void> {
  const db = admin();
  // today's batch: research spread over the coming mornings (lib/drop) doesn't hold up the shortlist
  const soon = new Date(Date.now() + 15 * 60_000).toISOString();
  const { count: left } = await db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("agent", "recon").neq("task", "scholarships").in("status", ["queued", "running"]).lte("run_at", soon);
  if (left) return;
  const { data: run } = await db.from("jobs").select("id").eq("user_id", userId).eq("agent", "recon").eq("task", "discover").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!run) {
    // no search of their own (a credit earned through an invite): the fit checks on the free shortlist are done, so
    // the best match goes into preparation
    const started = await autoPrepare(userId).catch(() => 0);
    if (started)
      await notify({ userId, key: `prepare-started:${dayKey()}`, kind: "shortlist", title: "Your free application has started", body: `The agents checked your shortlist against your record and started preparing ${started === 1 ? "the programme with the nearest deadline" : `the ${started} with the nearest deadlines`}. Drop it if you'd rather they work on another.`, href: "/shortlist", actionLabel: "Open shortlist", email: true }).catch(() => {});
    return;
  }
  const { count } = await db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "shortlisted");
  const { count: later } = await db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("agent", "recon").eq("task", "research_program").eq("status", "queued").gt("run_at", soon);
  const more = later ? ` ${later} more arrive over the next few mornings.` : "";
  // don't wait for the applicant to pick: start preparing the nearest deadlines (up to 3 in progress at once, within
  // their plan). they can drop any of them; the rest stay on the shortlist
  const started = await autoPrepare(userId).catch(() => 0);
  await notify({
    userId,
    key: `shortlist-ready:${run.id}`,
    kind: "shortlist",
    title: count ? `Your shortlist is ready: ${count} program${count === 1 ? "" : "s"}` : "Your shortlist run finished",
    body: count
      ? `Agents checked each program's official pages against your profile.${started ? ` They've started preparing the ${started} with the nearest deadlines; drop any you don't want.` : " Pick the ones you want and the agents start preparing them."}${more}`
      : "No programs passed the checks this time. Open the shortlist to see why and widen your search.",
    href: "/shortlist",
    actionLabel: "Open shortlist",
    email: true,
  });
}

// the shortlist's nearest deadlines go straight into preparation, so nobody waits on a click to start: the ones they could
// well get first, and an ambitious one only when there's nothing else (lib/chance). at most 3 in progress at once (preparing or approved), each one's credits set aside as it starts (lib/wallet), and never past
// the plan's application limit
export async function autoPrepare(userId: string): Promise<number> {
  const db = admin();
  // someone just exploring gets a shortlist, not essays: drafting starts when they pick a programme themselves
  const profile = await getProfile(userId);
  if (profile.goals.applying === "exploring") return 0;
  // the free tier drafts nothing until the agents are unlocked
  if (await isLocked(userId)) return 0;
  const { count: active } = await db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId).in("status", ["preparing", "ready_for_review", "packet_approved"]);
  const room = 3 - (active ?? 0);
  if (room <= 0) return 0;
  const { data: list } = await db
    .from("applications")
    .select(`id, program_id, programs(${CHANCE_COLUMNS}, schools(name, country, region))`)
    .eq("user_id", userId)
    .eq("status", "shortlisted")
    .or(`target_deadline.is.null,target_deadline.gte.${dayKey()}`) // never one whose date has passed
    .order("target_deadline", { ascending: true, nullsFirst: false })
    .limit(60);
  type Pick = { id: string; program_id: string; programs: Parameters<typeof factsOf>[0] | null };
  const hard = (a: Pick) => Number(!!a.programs && chanceOf(profile, factsOf(a.programs), dayKey()).band === "ambitious");
  const picks = ((list ?? []) as unknown as Pick[]).sort((a, b) => hard(a) - hard(b)).slice(0, room + 5);
  let n = 0;
  for (const a of picks) {
    if (n >= room) break;
    // the nearest deadline is the likeliest to be a wrong or closed one: checked against the school's rounds first
    if (await closedNow(a.id).catch(() => null)) continue;
    if (await checkLimit(userId, "application")) break;
    // its credits are set aside first: no credits, no start (the applicant hears once, lib/wallet)
    if (await holdApplication(userId, a.id)) {
      await lowCreditNotice(userId).catch(() => {});
      break;
    }
    const { error } = await db.from("applications").update({ status: "preparing" }).eq("id", a.id).eq("status", "shortlisted");
    if (error) {
      await releaseApplication(userId, a.id).catch(() => 0);
      continue;
    }
    await enqueue({ userId, agent: "strategist", task: "plan", payload: { applicationId: a.id }, idempotencyKey: `auto-prepare:${a.id}` });
    await logEvent({ userId, actor: "system", action: "application.prepare_requested", applicationId: a.id, programId: a.program_id, context: { auto: true } });
    await askForChromeFirst(userId, a.id).catch(() => {});
    n++;
  }
  // every portal emails a code or a link on the way: without gmail, each one waits for the applicant
  if (n && !(await canReadMail(userId).catch(() => true))) {
    await notify({ userId, key: "setup:gmail", kind: "setup", urgent: true, title: "Connect Gmail so applications don't wait on you", body: "Schools email a code or a link while the agents create your accounts. With Gmail connected the agents read them and carry on; without it, each one waits for you.", href: "/settings", actionLabel: "Connect Gmail" }).catch(() => {});
  }
  return n;
}

const dayKey = () => new Date().toISOString().slice(0, 10);

// the shortlist as early as the agents can search well: a level, at least one region, and either fields the
// applicant named or a document the agents have read. it used to wait for the last step of setup, and most people
// who told us what and where to study left before that and never saw a single program.
// once per applicant; returns true when it started.
export async function startShortlist(userId: string, source: string): Promise<boolean> {
  const db = admin();
  const profile = await getProfile(userId);
  if (!profile.goals.study_level || !(profile.preferences.regions ?? []).length) return false;
  if (!(profile.goals.fields ?? []).length) {
    const { count: read } = await db.from("documents").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "extracted");
    if (!read) return false;
  }
  // setup is done: a friend who invited them earns their reward (lib/referrals)
  await rewardOnIntake(userId).catch(() => {});
  // the awards they may apply for, from the funding catalog: there in their first session (lib/match-round)
  await awardsNow(userId, profile).catch(() => 0);
  const [{ count: apps }, { count: runs }] = await Promise.all([
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("agent", "recon").eq("task", "discover").in("status", ["queued", "running", "done"]),
  ]);
  if (apps || runs) return false;
  // Ivyward AI checks whether somewhere else beats their picks (agents/advisor), a few minutes in
  await enqueue({ userId, agent: "advisor", task: "destinations", idempotencyKey: `advise-destinations:${userId}`, runAt: new Date(Date.now() + 3 * 60_000) }).catch(() => {});
  // free, or a credit earned through an invite: the checked library's shortlist (lib/free-tier), checked against the
  // applicant when they hold the credit
  if (!(await searchesForUser(userId))) {
    const n = await placeLibraryShortlist(userId, source);
    if (n > 0 && !(await isLocked(userId))) await queueInstantMatches(userId).catch(() => 0);
    return (await welcomeSearch(userId, n, searchFields(profile))) || n > 0;
  }
  await enqueue({ userId, agent: "recon", task: "discover", idempotencyKey: `kickoff-discover:${userId}`, runAt: FIRST });
  // programmes already on file that fit, checked against this applicant in minutes (lib/matches)
  const instant = await queueInstantMatches(userId).catch(() => 0);
  await logEvent({ userId, actor: "system", action: "recon.requested", context: { source, early: true, instant } });
  return true;
}
