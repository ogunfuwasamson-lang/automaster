import "server-only";
import { every } from "@/lib/paging";
import { creditPolicy } from "@/lib/credit";
import { DEFAULT_POLICY } from "@/lib/credit-policy";
import { admin } from "@/lib/supabase/admin";
import { MILESTONES, MILESTONE_ACTIONS, journeys, type MilestoneKey, type UserJourney } from "@/lib/first-submission";
import { teamIds } from "@/lib/team";
import { budgetFor } from "@/lib/budget";
import { monthlyCapFor, tierOf } from "@/lib/credit-rules";
import { monthStartUTC } from "@/lib/pricing";

// everything the operator console counts, loaded once per request: every account, every application, the
// milestones each user reached, and when they were last active. team and test accounts are flagged, and left out
// of the numbers unless the operator asks to see everyone.

export const STAGES: { key: MilestoneKey | "signup"; label: string }[] = [{ key: "signup", label: "Signed up" }, ...MILESTONES.map((m) => ({ key: m.key, label: m.label }))];

export const SUBMITTED = new Set(["submitted", "under_review", "interview", "waitlisted", "admitted", "accepted", "rejected", "declined"]);

export interface Payment {
  userId: string;
  kind: string;
  amount: number | null;
  currency: string | null;
  at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  location: string | null; // where they live ("Lagos, Nigeria"), else the country they signed up from
  citizenship: string | null;
  // from "sharpen your matches" (lib/sharpen): who to spend on and how to talk to them
  applying: string | null; // this_cycle | next_year | exploring
  fundingNeed: string | null; // full | partial | self
  budgetUsd: number | null;
  joined: string;
  plan: string;
  admin: boolean;
  team: boolean;
  source: string;
  invited: boolean;
  referredBy: string | null; // who invited them
  setupRewardedAt: string | null; // when they finished setup through an invite (lib/referrals), if they did
  lastSignIn: string | null;
  lastActive: string | null; // the latest of: signing in, doing something in the app, talking to the interviewer
  stage: MilestoneKey | "signup";
  journey: UserJourney;
  apps: Record<string, number>;
  appCount: number;
  submitted: number;
  waiting: number; // applications the agents stopped on for this user
  docs: number;
  docKinds: Record<string, number>; // document kind -> how many
  deactivated: boolean; // staff turned the account off: no sign-in, agents stopped
  gmail: { email: string; status: string } | null;
  budget: number; // this month's AI allowance
  credits: number; // credits in the wallet to use now (lib/wallet)
  held: number; // credits set aside for applications in progress
  bonus: number; // the free submission accounts got from 14 to 24 nov, if unused
  payments: Payment[];
}

export interface AdminApp {
  id: string;
  userId: string;
  email: string;
  team: boolean;
  status: string;
  runner: string;
  reason: string | null;
  note: string;
  school: string;
  program: string | null;
  host: string | null;
  updated: string | null;
  submittedAt: string | null;
}

export function sourceOf(src: unknown): string {
  const s = (src ?? {}) as { utm_source?: string; referrer?: string; ref?: string; invite?: string };
  if (s.utm_source) return s.utm_source.replace(/^www\./, "");
  if (s.invite || s.ref) return "invite";
  if (s.referrer) {
    try {
      return new URL(s.referrer).hostname.replace(/^www\./, "");
    } catch {
      return s.referrer;
    }
  }
  return "direct";
}

const host = (u: string | null | undefined) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

// the pager lives in lib/paging (the scheduled passes page through too); the console keeps using it from here
export { every } from "@/lib/paging";

// when each account last signed in (auth keeps it; profiles don't)
// last sign-in per account, and which accounts are deactivated (banned in auth)
async function signIns(): Promise<{ out: Map<string, string>; banned: Set<string>; names: Map<string, string> }> {
  const out = new Map<string, string>();
  const banned = new Set<string>();
  const names = new Map<string, string>(); // the name google gave at sign-in, when there is one
  const auth = admin().auth.admin;
  for (let page = 1; page < 200; page++) {
    const { data, error } = await auth.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      if (u.last_sign_in_at) out.set(u.id, u.last_sign_in_at);
      const meta = (u.user_metadata ?? {}) as { full_name?: string; name?: string };
      const nm = (meta.full_name || meta.name || "").trim();
      if (nm) names.set(u.id, nm);
      const until = (u as { banned_until?: string | null }).banned_until;
      if (until && Date.parse(until) > Date.now()) banned.add(u.id);
    }
    if (data.users.length < 1000) break;
  }
  return { out, banned, names };
}

const later = (a: string | null | undefined, b: string | null | undefined) => (!a ? (b ?? null) : !b ? a : a > b ? a : b);

type ProfileRow = { id: string; email: string; full_name: string | null; billing_country: string | null; identity: unknown; first: string | null; last: string | null; preferred: string | null; created_at: string; plan: string | null; plan_until: string | null; monthly_budget_usd: number | null; is_admin: boolean | null; submission_credits: number | null; bonus_submissions: number | null; signup_source: unknown; referred_by: string | null; referral_rewarded_at: string | null; applying: string | null; need: string | null; budget: string | null };
type AppRow = { id: string; user_id: string; status: string; runner_status: string | null; runner_note: string | null; runner_state: unknown; runner_updated_at: string | null; portal_url: string | null; submitted_at: string | null; programs: unknown };

// review G4: what the console needs per account (first milestone times, last activity, sign-in, documents, credits),
// from the database one page of accounts a call (admin_user_rollup, migration 0046), instead of every event,
// document and credit row and the sign-in service 1,000 accounts at a time. null while the function isn't installed:
// loadAdmin reads the rows instead
export type Rollup = { user_id: string; firsts: Record<string, string> | null; last_active: string | null; last_sign_in: string | null; google_name: string | null; banned: boolean | null; docs: Record<string, number> | null; credits: number | string | null; held: number | string | null };
async function rollup(since: string): Promise<Rollup[] | null> {
  const out: Rollup[] = [];
  let after: string | null = null;
  for (let page = 0; page < 1000; page++) {
    const { data, error } = await admin().rpc("admin_user_rollup", { p_actions: MILESTONE_ACTIONS, p_since: since, p_after: after, p_limit: 1000 });
    if (error) {
      if (page === 0) return null;
      throw new Error(`admin_user_rollup: ${error.message}`);
    }
    const rows = (data ?? []) as Rollup[];
    out.push(...rows);
    if (rows.length < 1000) break;
    after = rows[rows.length - 1].user_id;
  }
  return out;
}

// the same, read row by row: before migration 0046
async function rowsPerAccount(monthAgo: string, now: string) {
  const db = admin();
  const [steps, activity, signin, docs, grants, held] = await Promise.all([
    every<{ user_id: string; action: string; created_at: string }>((a, b) => db.from("events").select("user_id, action, created_at").in("action", MILESTONE_ACTIONS).order("created_at", { ascending: true }).range(a, b)),
    // what the user did: their own actions, plus each message they sent the interviewer
    every<{ user_id: string; created_at: string }>((a, b) => db.from("events").select("user_id, created_at").or("actor.eq.user,action.eq.interview.turn").gte("created_at", monthAgo).order("created_at", { ascending: false }).range(a, b)),
    signIns().catch(() => ({ out: new Map<string, string>(), banned: new Set<string>(), names: new Map<string, string>() })),
    every<{ user_id: string; kind: string }>((a, b) => db.from("documents").select("user_id, kind").range(a, b)),
    // the credit wallet (lib/wallet): unexpired credits, and credits set aside for applications in progress
    every<{ user_id: string; remaining: number }>((a, b) => db.from("credit_grants").select("user_id, remaining").gt("remaining", 0).or(`expires_at.is.null,expires_at.gt.${now}`).range(a, b)).catch(() => []),
    every<{ user_id: string; amount: number }>((a, b) => db.from("credit_uses").select("user_id, amount").eq("status", "held").range(a, b)).catch(() => []),
  ]);
  const last = new Map<string, string>();
  for (const e of activity) if (!last.has(e.user_id)) last.set(e.user_id, e.created_at);
  const docKinds = new Map<string, Record<string, number>>();
  for (const d of docs) {
    const k = docKinds.get(d.user_id) ?? {};
    k[d.kind] = (k[d.kind] ?? 0) + 1;
    docKinds.set(d.user_id, k);
  }
  const walletOf = new Map<string, number>();
  for (const g of grants) walletOf.set(g.user_id, (walletOf.get(g.user_id) ?? 0) + Number(g.remaining || 0));
  const heldOf = new Map<string, number>();
  for (const h of held) heldOf.set(h.user_id, (heldOf.get(h.user_id) ?? 0) + Number(h.amount || 0));
  return { steps, last, signin, docKinds, walletOf, heldOf };
}

// one shape from either source
export function fromRollup(roll: Rollup[]) {
  const steps = roll.flatMap((r) => Object.entries(r.firsts ?? {}).map(([action, created_at]) => ({ user_id: r.user_id, action, created_at })));
  const last = new Map<string, string>();
  const signin = { out: new Map<string, string>(), banned: new Set<string>(), names: new Map<string, string>() };
  const docKinds = new Map<string, Record<string, number>>();
  const walletOf = new Map<string, number>();
  const heldOf = new Map<string, number>();
  for (const r of roll) {
    if (r.last_active) last.set(r.user_id, r.last_active);
    if (r.last_sign_in) signin.out.set(r.user_id, r.last_sign_in);
    if (r.banned) signin.banned.add(r.user_id);
    if (r.google_name) signin.names.set(r.user_id, r.google_name);
    if (r.docs) docKinds.set(r.user_id, r.docs);
    if (Number(r.credits)) walletOf.set(r.user_id, Number(r.credits));
    if (Number(r.held)) heldOf.set(r.user_id, Number(r.held));
  }
  return { steps, last, signin, docKinds, walletOf, heldOf };
}

export async function loadAdmin() {
  const db = admin();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const month = monthStartUTC();
  const now = new Date().toISOString();
  const [team, profiles, apps, roll, mail, pays] = await Promise.all([
    teamIds(),
    every<ProfileRow>((a, b) => db.from("profiles").select("id, email, full_name, billing_country, identity:profile->identity, first:portal_details->>legal_first_name, last:portal_details->>legal_last_name, preferred:portal_details->>preferred_name, created_at, plan, plan_until, monthly_budget_usd, is_admin, submission_credits, bonus_submissions, signup_source, referred_by, referral_rewarded_at, applying:profile->goals->>applying, need:profile->funding->>need, budget:profile->funding->>annual_budget_usd").order("created_at").range(a, b)),
    every<AppRow>((a, b) => db.from("applications").select("id, user_id, status, runner_status, runner_note, runner_state, runner_updated_at, portal_url, submitted_at, programs(name, schools(name))").order("id").range(a, b)),
    rollup(monthAgo).catch(() => null),
    every<{ user_id: string; email: string; status: string }>((a, b) => db.from("mail_accounts").select("user_id, email, status").range(a, b)),
    every<{ user_id: string; kind: string; amount: number | null; currency: string | null; created_at: string }>((a, b) => db.from("billing_events").select("user_id, kind, amount, currency, created_at").order("created_at", { ascending: false }).range(a, b)),
  ]);
  const { steps, last, signin, docKinds, walletOf, heldOf } = roll ? fromRollup(roll) : await rowsPerAccount(monthAgo, now);

  const policy = await creditPolicy().catch(() => DEFAULT_POLICY);
  const logins = signin.out;
  const trips = new Map(journeys(profiles.map((p) => ({ id: p.id, email: p.email, created_at: p.created_at })), steps).map((j) => [j.userId, j]));
  const email = new Map(profiles.map((p) => [p.id, p.email]));
  const gmail = new Map(mail.map((m) => [m.user_id, { email: m.email, status: m.status }]));
  const docCount = new Map<string, number>();
  for (const [u, k] of docKinds) docCount.set(u, Object.values(k).reduce((s, n) => s + Number(n || 0), 0));
  const payments: Payment[] = pays.map((p) => ({ userId: p.user_id, kind: p.kind, amount: p.amount != null ? Number(p.amount) : null, currency: p.currency, at: p.created_at }));

  const allApps: AdminApp[] = apps.map((a) => {
    const st = (a.runner_state ?? {}) as { reason?: string; last_url?: string };
    const p = a.programs as { name?: string; schools?: { name?: string } } | null;
    return {
      id: a.id,
      userId: a.user_id,
      email: email.get(a.user_id) ?? "",
      team: team.has(a.user_id),
      status: a.status,
      runner: a.runner_status ?? "idle",
      reason: a.runner_status === "failed" ? "failed" : (st.reason ?? null),
      note: a.runner_note ?? "",
      school: p?.schools?.name ?? "Unknown school",
      program: p?.name ?? null,
      host: host(st.last_url ?? a.portal_url),
      updated: a.runner_updated_at,
      submittedAt: a.submitted_at,
    };
  });
  const appsOf = new Map<string, AdminApp[]>();
  for (const a of allApps) appsOf.set(a.userId, [...(appsOf.get(a.userId) ?? []), a]);

  const users: AdminUser[] = profiles.map((p) => {
    const j = trips.get(p.id)!;
    const reached = [...MILESTONES].reverse().find((m) => j.at[m.key]);
    const mine = appsOf.get(p.id) ?? [];
    const counts: Record<string, number> = {};
    for (const a of mine) counts[a.status] = (counts[a.status] ?? 0) + 1;
    const paid = payments.filter((x) => x.userId === p.id);
    const thisMonth = paid.filter((x) => x.at >= month);
    return {
      id: p.id,
      email: p.email,
      // the name from wherever they gave it: the profile, the interview, the form details, then google
      name: p.full_name?.trim() || idOf(p).full_name?.trim() || [p.first, p.last].map((x) => x?.trim()).filter(Boolean).join(" ") || p.preferred?.trim() || signin.names.get(p.id) || null,
      ...placeOf(p),
      applying: p.applying ?? null,
      fundingNeed: p.need ?? null,
      budgetUsd: p.budget ? Number(p.budget) || null : null,
      joined: p.created_at,
      plan: p.plan ?? "free",
      admin: !!p.is_admin,
      team: team.has(p.id),
      source: sourceOf(p.signup_source),
      invited: !!p.referred_by,
      referredBy: p.referred_by ?? null,
      setupRewardedAt: p.referral_rewarded_at ?? null,
      lastSignIn: logins.get(p.id) ?? null,
      lastActive: later(last.get(p.id), logins.get(p.id)),
      stage: reached?.key ?? "signup",
      journey: j,
      apps: counts,
      appCount: mine.length,
      submitted: mine.filter((a) => SUBMITTED.has(a.status)).length,
      waiting: mine.filter((a) => a.runner === "needs_you" || a.runner === "failed").length,
      docs: docCount.get(p.id) ?? 0,
      docKinds: docKinds.get(p.id) ?? {},
      deactivated: signin.banned.has(p.id),
      gmail: gmail.get(p.id) ?? null,
      // the plan's month, then the free tier's smaller amounts for accounts that haven't paid (lib/credit-rules)
      budget: ((planned: number) =>
        p.monthly_budget_usd != null || p.is_admin || team.has(p.id)
          ? planned
          : monthlyCapFor(
              tierOf({
                staff: false,
                paid: paid.length > 0 || p.plan === "pro",
                credits: (walletOf.get(p.id) ?? 0) + (heldOf.get(p.id) ?? 0),
                signedWithFree: mine.some((a) => a.status === "packet_approved") && (p.bonus_submissions ?? 0) > 0,
              }),
              planned,
            ))(
        budgetFor(
          { plan: p.plan, plan_until: p.plan_until, monthly_budget_usd: p.monthly_budget_usd, is_admin: p.is_admin },
          thisMonth.filter((x) => x.kind === "submission").length,
          thisMonth.filter((x) => x.kind === "pack").length,
          policy.staffMonthlyUsd,
        ),
      ),
      credits: walletOf.get(p.id) ?? 0,
      held: heldOf.get(p.id) ?? 0,
      bonus: p.bonus_submissions ?? 0,
      payments: paid,
    };
  });

  return { users, apps: allApps, team, payments };
}

export type AdminData = Awaited<ReturnType<typeof loadAdmin>>;

// the slice the operator is looking at: real users only, unless they asked for everyone
export function scope(d: AdminData, everyone: boolean) {
  const users = everyone ? d.users : d.users.filter((u) => !u.team);
  const ids = new Set(users.map((u) => u.id));
  return { users, ids, apps: d.apps.filter((a) => ids.has(a.userId)), payments: d.payments.filter((p) => ids.has(p.userId)), hidden: d.users.length - users.length };
}

// a two-letter code as a country name ("NG" -> "Nigeria"); anything else as written
const regions = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();
export function countryName(c: string | null | undefined): string | null {
  const v = (c ?? "").trim();
  if (!v) return null;
  if (/^[A-Za-z]{2}$/.test(v)) {
    try {
      return regions?.of(v.toUpperCase()) ?? v.toUpperCase();
    } catch {
      return v.toUpperCase();
    }
  }
  return v;
}

// where someone is: the city and country they told the interviewer, else the country their payments are priced in
type Identity = { full_name?: string | null; city?: string | null; country_of_residence?: string | null; citizenship?: string | null };
const idOf = (p: Pick<ProfileRow, "identity">): Identity => (p.identity && typeof p.identity === "object" ? (p.identity as Identity) : {});
function placeOf(p: Pick<ProfileRow, "billing_country" | "identity">): { location: string | null; citizenship: string | null } {
  const i = idOf(p);
  const city = typeof i.city === "string" ? i.city.trim() : "";
  const country = countryName(i.country_of_residence) ?? countryName(p.billing_country);
  const location = [city, country].filter(Boolean).join(", ") || null;
  return { location, citizenship: countryName(i.citizenship) };
}
