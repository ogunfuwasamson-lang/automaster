import "server-only";
import * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { saveIssuedLogin } from "@/lib/vault";
import { recentMail } from "@/lib/gmail";
import { extractCredentials, extractVerification, fromPortal } from "@/lib/verify-mail";
import { hostRoot, sameSite } from "@/lib/site-trust";

// what a run looks up in the applicant's mail: codes, verification and reset links, and a login a school sent

const CredOut = z.object({ username: z.string(), password: z.string() });

// a login the portal emailed to the applicant, read from their inbox and kept in the vault
export async function issuedLogin(userId: string, applicationId: string, jobId: string | null, host: string, since: number) {
  const root = hostRoot(host);
  // the inbox when gmail is connected, and any email the applicant pasted in (hec montréal emails its own login)
  const mails = [...(await recentMail(userId, `in:anywhere -in:trash newer_than:60d from:${root} (password OR "user id" OR userid OR username OR identifiant OR "mot de passe" OR account OR compte)`, 6).catch(() => [])), ...(await pastedMail(userId, root, since).catch(() => []))];
  // only an email Gmail confirmed came from the school, or one the applicant pasted: a made-up "your password is" would
  // otherwise replace the real login
  for (const m of mails.filter((x) => x.at >= since && x.proved).sort((a, b) => b.at - a.at)) {
    let c = extractCredentials(m);
    if (!c.username || !c.password) {
      // unusual wording: let the cheap model read just this one email
      try {
        const { output } = await runStructured({
          userId,
          agent: "runner",
          jobId: jobId ?? undefined,
          promptVersion: "issued-login-v1",
          tier: "cheap",
          system: "extract the portal login (user id or username, and password) that this email gives the applicant. empty strings if the email doesn't contain one. copy them exactly.",
          prompt: `subject: ${m.subject}\n\n${(m.text || m.html.replace(/<[^>]+>/g, " ")).slice(0, 4000)}`,
          schema: CredOut,
          maxTokens: 200,
        });
        c = { username: output.username || c.username, password: output.password || c.password };
      } catch {
        /* keep what the patterns found */
      }
    }
    if (c.username && c.password) return saveIssuedLogin(userId, applicationId, host, c.username, c.password);
  }
  return null;
}

// the password reset email a portal sent after `since`: the first link on the school's site that looks like a reset
export async function findResetLink(userId: string, host: string, since: number): Promise<string | null> {
  const root = hostRoot(host);
  // look back to when the account was made: a portal account created days ago still has its activation email
  // waiting (mcgill's was 2 weeks old when the agents went looking with a 1-day window and gave up)
  const days = Math.min(30, Math.max(1, Math.ceil((Date.now() - since) / 86_400_000) + 1));
  const mails = [...(await recentMail(userId, `in:anywhere -in:trash newer_than:${days}d (from:${root} OR subject:(password OR reset OR "mot de passe"))`, 8).catch(() => [])), ...(await pastedMail(userId, root, since))];
  for (const m of mails.filter((x) => x.at >= since - 60_000).sort((a, b) => b.at - a.at)) {
    const links = [...`${m.html} ${m.text}`.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((x) => x[0].replace(/&amp;/g, "&").replace(/[.,;]+$/, ""));
    const hit = links.find((l) => {
      try {
        const u = new URL(l);
        return sameSite(u.hostname, host) && /(reset|password|passwd|recover|forgot|token|change|pwd)/i.test(u.pathname + u.search);
      } catch {
        return false;
      }
    });
    if (hit) return hit;
  }
  return null;
}

// "we've emailed you a link to complete your application": the newest such link from the school, to its own portal
export async function findResumeLink(userId: string, host: string): Promise<string | null> {
  const root = hostRoot(host);
  const mails = await recentMail(userId, `in:anywhere -in:trash newer_than:14d from:${root}`, 10);
  for (const m of mails.sort((a, b) => b.at - a.at)) {
    const links = [...`${m.html} ${m.text}`.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((x) => x[0].replace(/&amp;/g, "&").replace(/[.,;]+$/, ""));
    const hit = links.find((l) => {
      try {
        const u = new URL(l);
        return sameSite(u.hostname, host) && /(application|apply|applicant|resume|continue|complete|form|portal|token|key|ref)/i.test(u.pathname + u.search) && !/(unsubscribe|privacy|policy|terms|facebook|twitter|instagram|linkedin|youtube)/i.test(l);
      } catch {
        return false;
      }
    });
    if (hit) return hit;
  }
  return null;
}

// school emails pasted into Ivyward for this applicant, shaped like gmail messages: from this school's site (or
// mentioning it), since a time. how applicants without Gmail connected get codes and reset links to the agents
export async function pastedMail(userId: string, root: string, since: number) {
  const { data } = await admin()
    .from("pasted_mail")
    .select("id, from_addr, subject, body, created_at")
    .eq("user_id", userId)
    .gte("created_at", new Date(since - 60_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(10);
  const site = root.split(".")[0];
  return (data ?? [])
    .filter((m) => `${m.from_addr ?? ""} ${m.subject ?? ""} ${m.body}`.toLowerCase().includes(site.toLowerCase()))
    .map((m) => ({ id: m.id as string, threadId: null, from: (m.from_addr as string) ?? `pasted@${root}`, subject: (m.subject as string) ?? "", text: m.body as string, html: "", at: Date.parse(m.created_at as string), proved: true }));
}

export async function findVerification(userId: string, host: string, since: number) {
  const root = hostRoot(host);
  const days = Math.min(30, Math.max(1, Math.ceil((Date.now() - since) / 86_400_000) + 1));
  const mails = [...(await recentMail(userId, `in:anywhere -in:trash newer_than:${days}d (from:${root} OR subject:(verify OR verification OR code OR confirm OR activate OR account OR pin))`, 8).catch(() => [])), ...(await pastedMail(userId, root, since))];
  // the inbox search is broad (any subject with "code"): only the portal's own emails count. a pasted email was
  // chosen for this school by the applicant
  for (const m of mails.filter((x) => x.at >= since - 60_000 && (x.from.startsWith("pasted@") || fromPortal(x, host))).sort((a, b) => b.at - a.at)) {
    const v = extractVerification(m, host);
    if (v.code || v.link) return v;
  }
  return null;
}
