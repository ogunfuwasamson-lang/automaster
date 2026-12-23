import "server-only";
import { randomInt } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { decrypt, encrypt, firstKeyHash } from "@/lib/crypto";
import { hostOfUrl, hostRoot, sameSite } from "@/lib/site-trust";
import { DEFAULT_POLICY, buildPassword, type PasswordPolicy } from "@/lib/password-policy";

// portal logins the agents create for the applicant. their email, a generated password, encrypted at rest.

// 16 chars, upper, lower, digit and a symbol by default; the site's own rules when its page states them
// (lib/password-policy). no look-alike characters
export function generatePassword(policy: PasswordPolicy = DEFAULT_POLICY): string {
  return buildPassword(policy, (n) => randomInt(n));
}

export interface PortalLogin {
  id: string;
  login_email: string;
  password: string;
  status: string;
  answers?: string[]; // answers for the account's security questions, in the order the questions appear
}

// answers to a portal's security questions ("Your pet's name"): made up, never the applicant's real ones, worked out
// from the site and the login, and the same when the password changes. shown with the password under "Your portal
// login". Since review S8 they're also saved with the login (answers_enc, migration 0047), so changing the
// encryption key can never change them; until a login has them saved they're worked out with the first key
export function securityAnswers(host: string, email: string, n = 3): string[] {
  return Array.from({ length: n }, (_, i) => firstKeyHash(`security-answer|${hostRoot(host)}|${email.toLowerCase()}|${i}`).replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toLowerCase());
}

// a login's answers: the saved ones, else worked out as before
export function answersOf(row: { portal_host: string; login_email: string; answers_enc?: string | null }): string[] {
  if (row.answers_enc) {
    try {
      const a = JSON.parse(decrypt(row.answers_enc)) as unknown;
      if (Array.isArray(a) && a.length && a.every((x) => typeof x === "string")) return a as string[];
    } catch {
      // unreadable: worked out instead
    }
  }
  return securityAnswers(row.portal_host, row.login_email);
}

// keep a login's answers with it (review S8). Before migration 0047 there's no column to keep them in: nothing is
// saved, and they're worked out as before. `replace`: the login's email changed, and its answers with it, as before
export async function saveAnswers(id: string, host: string, email: string, replace = false): Promise<boolean> {
  const q = admin().from("portal_accounts").update({ answers_enc: encrypt(JSON.stringify(securityAnswers(host, email))) }).eq("id", id);
  const { error } = await (replace ? q : q.is("answers_enc", null));
  return !error;
}

// which saved login belongs on this host. The exact host first; then one made on the same school's site (sign-in often
// moves from apply.x.edu to login.x.edu); then this application's own login, but only on the application form the
// student applies through. Never on any other site: a page that merely asks for a password used to get the one saved
// for the application (audit, 23 dec 2026)
type LoginRow = { portal_host: string; application_id: string | null; created_at: string };
export function pickLogin<T extends LoginRow>(rows: T[], host: string, applicationId?: string, formHosts: string[] = []): T | null {
  const newest = [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const own = newest.filter((r) => applicationId && r.application_id === applicationId);
  return (
    rows.find((r) => r.portal_host === host) ??
    own.find((r) => sameSite(r.portal_host, host)) ??
    newest.find((r) => sameSite(r.portal_host, host)) ??
    (formHosts.some((f) => sameSite(f, host)) ? own[0] : undefined) ??
    null
  );
}

export async function getLogin(userId: string, host: string, applicationId?: string): Promise<PortalLogin | null> {
  // every column: answers_enc exists from migration 0047
  const { data } = await admin().from("portal_accounts").select("*").eq("user_id", userId);
  const rows = data ?? [];
  let pick = pickLogin(rows, host, applicationId);
  // a login of this application's, made on another site than this one: is this the application's own form?
  if (!pick && applicationId && rows.some((r) => r.application_id === applicationId)) {
    const { data: app } = await admin().from("applications").select("portal_url").eq("id", applicationId).eq("user_id", userId).maybeSingle();
    pick = pickLogin(rows, host, applicationId, [hostOfUrl(app?.portal_url)].filter(Boolean));
  }
  return pick ? { id: pick.id, login_email: pick.login_email, password: decrypt(pick.password_enc), status: pick.status, answers: answersOf(pick) } : null;
}

export async function createLogin(userId: string, applicationId: string, host: string, email: string, policy?: PasswordPolicy): Promise<PortalLogin> {
  const existing = await getLogin(userId, host, applicationId);
  if (existing) return existing;
  const password = generatePassword(policy);
  const { data, error } = await admin()
    .from("portal_accounts")
    .insert({ user_id: userId, application_id: applicationId, portal_host: host, login_email: email, password_enc: encrypt(password) })
    .select("id")
    .single();
  if (error) throw new Error(`vault: ${error.message}`);
  await saveAnswers(data.id as string, host, email);
  return { id: data.id as string, login_email: email, password, status: "created", answers: securityAnswers(host, email) };
}

export async function markLogin(id: string, status: "verified" | "failed") {
  await admin().from("portal_accounts").update({ status }).eq("id", id);
}

// a login the portal itself issued (emailed to the applicant): replaces whatever we had for that site
export async function saveIssuedLogin(userId: string, applicationId: string, host: string, username: string, password: string): Promise<PortalLogin> {
  const { data, error } = await admin()
    .from("portal_accounts")
    .upsert({ user_id: userId, application_id: applicationId, portal_host: host, login_email: username, password_enc: encrypt(password), status: "created" }, { onConflict: "user_id,portal_host" })
    .select("id")
    .single();
  if (error) throw new Error(`vault: ${error.message}`);
  await saveAnswers(data.id as string, host, username, true);
  return { id: data.id as string, login_email: username, password, status: "created" };
}

// a new password for a login, after the portal rejected the old one and the agents reset it. saved before it's used,
// so a run that dies mid-reset never loses the password the portal now has.
export async function rotatePassword(userId: string, host: string, applicationId: string, email: string, policy?: PasswordPolicy): Promise<PortalLogin> {
  const cur = await getLogin(userId, host, applicationId);
  const password = generatePassword(policy);
  if (!cur) return createLogin(userId, applicationId, host, email, policy);
  const { error } = await admin().from("portal_accounts").update({ password_enc: encrypt(password), status: "created" }).eq("id", cur.id).eq("user_id", userId);
  if (error) throw new Error(`vault: ${error.message}`);
  return { ...cur, password, status: "created" };
}
