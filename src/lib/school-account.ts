import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { doorOf, madeIt, type Door } from "@/lib/open-door";
import { hostOfUrl } from "@/lib/site-trust";
import { createLogin, getLogin, rotatePassword, saveAnswers } from "@/lib/vault";
import { encrypt } from "@/lib/crypto";
import { keptAway } from "@/lib/kept-away";
import { recall, trusted } from "@/lib/school-memory";
import { setRunner, type RunnerState } from "@/lib/runner-state";

// the account on a school's site that the applicant makes themselves, while their essays are being written (lib/open-door
// has the rules): the link, the email and a password for it, "I've made it", and the pass that finds each school's form in
// time. nothing here asks a model, so it goes on while the AI is paused

type Row = { id: string; status: string; target_deadline: string | null; portal_url: string | null; runner_status: string | null; runner_mode: string | null; runner_state: RunnerState | null; programs: { degree: string | null; school_id: string; schools: { name: string } } | null };
const COLS = "id, status, target_deadline, portal_url, runner_status, runner_mode, runner_state, programs(degree, school_id, schools(name))";
const LIVE = ["preparing", "ready_for_review", "packet_approved"];

const load = async (userId: string, id: string): Promise<Row | null> => {
  const { data } = await admin().from("applications").select(COLS).eq("id", id).eq("user_id", userId).maybeSingle();
  return (data as unknown as Row | null) ?? null;
};
const day = () => new Date().toISOString().slice(0, 10);
const doorFor = (a: Row): Door | null => doorOf({ status: a.status, closed: !!a.target_deadline && a.target_deadline < day(), award: a.programs?.degree === "Scholarship", school: a.programs?.schools.name ?? "the school", st: a.runner_state });

// the email their accounts are made with: the one they gave for forms, else the inbox the agents can read, else the one they
// sign in to Ivyward with (the same choice as the fill sheet: lib/runner)
export async function accountEmail(userId: string): Promise<string | null> {
  const db = admin();
  const [{ data: prof }, { data: mail }] = await Promise.all([db.from("profiles").select("email, portal_details").eq("id", userId).maybeSingle(), db.from("mail_accounts").select("email, status").eq("user_id", userId).maybeSingle()]);
  const given = (prof?.portal_details as { email?: string } | null)?.email?.trim();
  if (given) return given;
  if (mail?.status === "active" && mail.email) return mail.email as string;
  return (prof?.email as string | null) ?? (await db.auth.admin.getUserById(userId)).data?.user?.email ?? null;
}

export type AccountShown = { url: string; host: string; email: string; password: string; have: boolean };

// what to make the account with. the same email and password come back each time, and the agents sign in with them later
export async function showAccount(userId: string, id: string, another = false): Promise<AccountShown | null> {
  const a = await load(userId, id);
  const st = a?.runner_state;
  const url = st?.portal?.url ?? a?.portal_url;
  const host = hostOfUrl(url);
  if (!a || !LIVE.includes(a.status) || !url || !host) return null;
  const email = await accountEmail(userId);
  if (!email) return null;
  const had = await getLogin(userId, host, id);
  // "their site refused it": letters and numbers only, which every site takes
  const login = another && had && had.status !== "verified" ? await rotatePassword(userId, host, id, had.login_email, { min: 12, max: 14, symbols: "none" }) : (had ?? (await createLogin(userId, id, host, email, st?.portal?.rules ?? undefined)));
  await admin().from("portal_accounts").update({ revealed_at: new Date().toISOString() }).eq("id", login.id);
  await logEvent({ userId, actor: "user", action: "runner.login_revealed", applicationId: id, context: { host, for: "account", ...(another ? { another: true } : {}) } });
  return { url: doorFor(a)?.url ?? url, host, email: login.login_email, password: login.password, have: login.status === "verified" };
}

// they made it. every application of theirs on that site has its account now, and a signed one that waited for it can go on
export async function accountMade(userId: string, id: string, own?: { login: string; password: string }): Promise<{ ok: boolean; go: string[] }> {
  const a = await load(userId, id);
  const host = hostOfUrl(a?.runner_state?.portal?.url ?? a?.portal_url);
  if (!a || !host || !LIVE.includes(a.status)) return { ok: false, go: [] };
  const db = admin();
  if (own) {
    const { data: saved, error } = await db.from("portal_accounts").upsert({ user_id: userId, application_id: id, portal_host: host, login_email: own.login, password_enc: encrypt(own.password), status: "created" }, { onConflict: "user_id,portal_host" }).select("id").maybeSingle();
    if (error || !saved) return { ok: false, go: [] };
    await saveAnswers(saved.id as string, host, own.login, true);
  } else if (!(await getLogin(userId, host, id))) await showAccount(userId, id); // pressed without opening the password: there is one to sign in with all the same
  const { data: all } = await db.from("applications").select(COLS).eq("user_id", userId).in("status", LIVE);
  const go: string[] = [];
  for (const x of (all ?? []) as unknown as Row[]) {
    const here = hostOfUrl(x.runner_state?.portal?.url ?? x.portal_url);
    if (x.id !== id && (here !== host || madeIt(x.runner_state))) continue;
    const waits = x.status === "packet_approved" && x.runner_status === "needs_you" && x.runner_state?.reason === "account";
    // the agents sign in, and never press "Create account" on a site where there is one already
    await setRunner(x.id, { runner_state: { ...(x.runner_state ?? {}), accountAt: Date.now(), accountBy: "them", triedCreate: true, reset: undefined, samePageCount: 0 } });
    if (waits || (x.id === id && x.status === "packet_approved")) go.push(x.id);
  }
  await logEvent({ userId, actor: "user", action: "runner.account_made", applicationId: id, context: { host, own: !!own } });
  return { ok: true, go };
}

// a signed application whose form is found and has no account yet: theirs to make, before a browser opens there and runs
// into the sign-up page. true when it now waits for them
export async function askForAccount(userId: string, id: string): Promise<boolean> {
  const a = await load(userId, id);
  if (!a || a.status !== "packet_approved" || !["ready", "running", "needs_you"].includes(a.runner_status ?? "") || (a.runner_mode ?? "cloud") !== "cloud") return false;
  const st = a.runner_state ?? ({} as RunnerState);
  const door = doorFor(a);
  if (!door || st.totalSteps) return false;
  const had = await getLogin(userId, door.host, id).catch(() => null);
  if (had?.status === "verified") return false; // the agents have signed in there before
  // a site that has let the agents make accounts is left to them
  const known = await recall(a.programs?.school_id, ["portal"]).catch(() => []);
  if (known.some((f) => f.key === `${door.host.replace(/^www\./, "")}:signup_ok` && trusted(f))) return false;
  if (a.runner_status === "needs_you" && st.reason === "account") return true;
  const email = had ? null : await accountEmail(userId);
  if (email) await createLogin(userId, id, door.host, email, st.portal?.rules ?? undefined);
  const note = `make your account on ${door.site}'s site: the agents sign in with it and fill in the form`;
  await setRunner(id, { runner_status: "needs_you", runner_note: note, runner_state: { ...st, reason: "account", wait: null, resting: null } });
  await logEvent({ userId, actor: "agent:runner", action: "runner.needs_you", applicationId: id, channel: "portal", context: { reason: "account", note, first: true } });
  return true;
}

// each school's form, found while the essays are being written: the nearest closing date first, a few every half hour,
// once for each application
const PASS = 20;
export async function findForms(now = new Date()): Promise<number> {
  const today = now.toISOString().slice(0, 10);
  const { data, error } = await admin()
    .from("applications")
    .select("id, user_id, target_deadline, programs!inner(degree)")
    .in("status", LIVE)
    .is("runner_state->portal", null)
    .neq("programs.degree", "Scholarship")
    .or(`target_deadline.is.null,target_deadline.gte.${today}`)
    .order("target_deadline", { ascending: true, nullsFirst: false })
    .limit(PASS);
  if (error) throw new Error(error.message);
  for (const a of data ?? []) {
    const [uid, id] = [a.user_id as string, a.id as string];
    // a school that asked us to stay off its site, or a store's test account: marked as looked at, so it doesn't come up again
    if (await keptAway(uid, id).catch(() => null)) await setRunner(id, { runner_state: { ...((await load(uid, id))?.runner_state ?? {}), portal: { ok: false, at: now.getTime(), how: "left to the applicant" } } });
    else await enqueue({ userId: uid, agent: "runner", task: "find_form", payload: { applicationId: id }, idempotencyKey: `find_form:${id}` });
  }
  return data?.length ?? 0;
}

// do they have an account on this site already, from another application or one the agents signed in with?
export async function accountThere(userId: string, host: string, exceptId: string): Promise<boolean> {
  if (!host) return false;
  if ((await getLogin(userId, host).catch(() => null))?.status === "verified") return true;
  const { data } = await admin().from("applications").select("id, portal_url, runner_state").eq("user_id", userId).neq("id", exceptId).limit(300);
  return ((data ?? []) as unknown as Row[]).some((x) => madeIt(x.runner_state) && hostOfUrl(x.runner_state?.portal?.url ?? x.portal_url) === host);
}
