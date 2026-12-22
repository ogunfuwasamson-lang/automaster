import "server-only";
import { sesReady, sesSend } from "@/lib/ses";
import { unsubscribeHeaders } from "@/lib/unsubscribe";

// Ivyward's own email (the daily digest and other notices to the applicant), sent from tryivyward.com. Emails to
// schools never go this way: those go from the applicant's own Gmail (lib/gmail.ts).
// Sign-in emails are sent by Supabase through its own SMTP settings (Authentication > Emails > SMTP).
//
// Up to four providers, so one running out doesn't stop the mail (29 Nov 2026: Telegram sign-ups passed Resend's
// free 100 a day). Each is used only when its keys are set, in this order unless EMAIL_PROVIDERS says otherwise
// (e.g. "ses,brevo,resend"); the next is tried when one refuses for its quota, a rate limit, an outage or SES's sandbox:
//   Unosend     UNOSEND_API_KEY                                                  the founder's paid account (5 Dec 2026,
//               about 15,000 emails); first unless EMAIL_PROVIDERS names it somewhere else
//   Resend      RESEND_API_KEY                                                   free 100 a day
//   Brevo       BREVO_API_KEY                                                    free 300 a day
//   Amazon SES  AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY  about $0.10 per 1,000 (lib/ses.ts)
// EMAIL_PROVIDER=brevo (older setting) puts Brevo first.

const FROM = () => process.env.EMAIL_FROM || "Ivyward <hello@tryivyward.com>";
const REPLY_TO = () => process.env.EMAIL_REPLY_TO || undefined;

export const systemMailReady = () => !!(process.env.UNOSEND_API_KEY || process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || sesReady());

type Mail = { to: string; subject: string; text: string; html?: string; unsubscribeUrl?: string; tag?: string; attachments?: { filename: string; content: string; content_type?: string }[] };

class ProviderError extends Error {
  constructor(message: string, public retryElsewhere: boolean) {
    super(message);
  }
}

// "Name <a@b>" -> { name, email }
export function parseFrom(from: string): { name?: string; email: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, "") || undefined, email: m[2].trim() } : { email: from.trim() };
}

// a refusal another provider could get past: quota, rate limit, the provider down. Not a bad address or a bad
// request, which would fail the same way everywhere.
export function worthAnotherProvider(status: number, message = ""): boolean {
  return status === 429 || status >= 500 || status === 0 || /quota|limit|exceeded|daily|monthly|suspend|unavailable|timeout|not verified|sandbox|throttl/i.test(message);
}

async function viaResend(m: Mail, key: string): Promise<{ id: string }> {
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: FROM(),
        to: [m.to],
        subject: m.subject,
        text: m.text,
        ...(m.html ? { html: m.html } : {}),
        ...(m.attachments?.length ? { attachments: m.attachments } : {}),
        ...(REPLY_TO() ? { reply_to: REPLY_TO() } : {}),
        ...(m.unsubscribeUrl ? { headers: unsubscribeHeaders(m.unsubscribeUrl) } : {}),
        ...(m.tag ? { tags: [{ name: "kind", value: m.tag }] } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new ProviderError(`resend: ${(e as Error).message}`, true);
  }
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (!res.ok || !json.id) {
    const msg = `${json.name ?? ""} ${json.message ?? res.status}`.trim();
    throw new ProviderError(`resend: ${msg}`, worthAnotherProvider(res.status, msg));
  }
  return { id: json.id };
}

// unosend.co: Resend-like API (POST /emails). Open and click tracking off, as with the others: links in Ivyward's
// emails (sign-in, unsubscribe) must reach the reader unchanged
async function viaUnosend(m: Mail, key: string): Promise<{ id: string }> {
  let res: Response;
  try {
    res = await fetch("https://api.unosend.co/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: FROM(),
        to: [m.to],
        subject: m.subject,
        text: m.text,
        ...(m.html ? { html: m.html } : {}),
        ...(m.attachments?.length ? { attachments: m.attachments.map((a) => ({ filename: a.filename, content: a.content, content_type: a.content_type ?? "application/octet-stream" })) } : {}),
        ...(REPLY_TO() ? { reply_to: REPLY_TO() } : {}),
        ...(m.unsubscribeUrl ? { headers: unsubscribeHeaders(m.unsubscribeUrl) } : {}),
        ...(m.tag ? { tags: [{ name: "kind", value: m.tag }] } : {}),
        tracking: { open: false, click: false },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new ProviderError(`unosend: ${(e as Error).message}`, true);
  }
  const json = (await res.json().catch(() => ({}))) as { success?: boolean; data?: { id?: string }; error?: string | { message?: string }; message?: string };
  const id = json.data?.id;
  if (!res.ok || !id) {
    const msg = (typeof json.error === "string" ? json.error : json.error?.message) ?? json.message ?? String(res.status);
    throw new ProviderError(`unosend: ${msg}`, worthAnotherProvider(res.status, msg));
  }
  return { id };
}

async function viaBrevo(m: Mail, key: string): Promise<{ id: string }> {
  const sender = parseFrom(FROM());
  const reply = REPLY_TO();
  let res: Response;
  try {
    res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender,
        to: [{ email: m.to }],
        subject: m.subject,
        textContent: m.text,
        ...(m.html ? { htmlContent: m.html } : {}),
        ...(m.attachments?.length ? { attachment: m.attachments.map((a) => ({ name: a.filename, content: a.content })) } : {}),
        ...(reply ? { replyTo: parseFrom(reply) } : {}),
        ...(m.unsubscribeUrl ? { headers: unsubscribeHeaders(m.unsubscribeUrl) } : {}),
        ...(m.tag ? { tags: [m.tag] } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new ProviderError(`brevo: ${(e as Error).message}`, true);
  }
  const json = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string; code?: string };
  if (!res.ok || !json.messageId) {
    const msg = `${json.code ?? ""} ${json.message ?? res.status}`.trim();
    throw new ProviderError(`brevo: ${msg}`, worthAnotherProvider(res.status, msg));
  }
  return { id: json.messageId };
}

async function viaSes(m: Mail): Promise<{ id: string }> {
  // SES's simple message has no attachments here: leave those to the other providers
  if (m.attachments?.length) throw new ProviderError("ses: attachments go through another provider", true);
  let r: Awaited<ReturnType<typeof sesSend>>;
  try {
    r = await sesSend({ from: FROM(), to: m.to, subject: m.subject, text: m.text, html: m.html, replyTo: REPLY_TO(), unsubscribeUrl: m.unsubscribeUrl, tag: m.tag });
  } catch (e) {
    throw new ProviderError(`ses: ${(e as Error).message}`, true);
  }
  if (r.status < 200 || r.status >= 300 || !r.id) {
    const msg = `${r.message ?? r.status}`;
    throw new ProviderError(`ses: ${msg}`, worthAnotherProvider(r.status, msg));
  }
  return { id: r.id };
}

const NAMES = ["unosend", "resend", "brevo", "ses"] as const;
type Provider = { name: (typeof NAMES)[number]; ready: boolean; send: (m: Mail) => Promise<{ id: string }> };

export function providerOrder(env: Record<string, string | undefined> = process.env): Provider["name"][] {
  const list = (env.EMAIL_PROVIDERS || (env.EMAIL_PROVIDER === "brevo" ? "brevo,resend,ses" : "resend,brevo,ses"))
    .split(",").map((x) => x.trim().toLowerCase()).filter((x): x is Provider["name"] => (NAMES as readonly string[]).includes(x));
  // unosend is the paid account (5 dec 2026): it leads unless EMAIL_PROVIDERS puts it somewhere on purpose
  if (!list.includes("unosend")) list.unshift("unosend");
  for (const n of NAMES) if (!list.includes(n)) list.push(n);
  return [...new Set(list)];
}

// a provider that said it's out of its daily or monthly quota is skipped until the next UTC day (30 Nov 2026: Resend's
// 100 a day ran out at 06:23 and every later email asked it again first); one that rate-limited, for a minute.
// The last refusal from each is kept for the admin check (mailCheck).
const benched = new Map<Provider["name"], number>();
export const lastRefusal = new Map<Provider["name"], { at: string; error: string }>();

// for tests
export function resetMailState() {
  benched.clear();
  lastRefusal.clear();
  Object.assign(brevoSent, { day: "", n: 0 });
}

export function benchUntil(message: string, now = Date.now()): number | null {
  if (/quota|daily|monthly|exceeded/i.test(message)) {
    const d = new Date(now);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  }
  if (/rate|429|throttl|too many/i.test(message)) return now + 60_000;
  return null;
}

function providers(): Record<Provider["name"], Provider> {
  const unosend = process.env.UNOSEND_API_KEY;
  const resend = process.env.RESEND_API_KEY;
  const brevo = process.env.BREVO_API_KEY;
  return {
    unosend: { name: "unosend", ready: !!unosend, send: (x) => viaUnosend(x, unosend!) },
    resend: { name: "resend", ready: !!resend, send: (x) => viaResend(x, resend!) },
    brevo: { name: "brevo", ready: !!brevo, send: (x) => viaBrevoCapped(x, brevo!) },
    ses: { name: "ses", ready: sesReady(), send: viaSes },
  };
}

// Brevo's free 300 a day is shared with the sign-in emails, which Supabase sends through Brevo's SMTP. Ivyward's own
// mail takes at most BREVO_DAILY_CAP of them (default 150) so sign-in links always have room. Counted per UTC day on
// this server; a restart starts the count again, which only errs by a few.
const brevoSent = { day: "", n: 0 };
export const brevoCap = () => Math.max(0, Number(process.env.BREVO_DAILY_CAP ?? 150) || 0);
async function viaBrevoCapped(m: Mail, key: string): Promise<{ id: string }> {
  const day = new Date().toISOString().slice(0, 10);
  if (brevoSent.day !== day) Object.assign(brevoSent, { day, n: 0 });
  if (brevoSent.n >= brevoCap()) throw new ProviderError(`brevo: Ivyward's daily share is used (${brevoCap()}; the rest is kept for sign-in emails)`, true);
  const r = await viaBrevo(m, key);
  brevoSent.n++;
  return r;
}

export async function sendSystem(m: Mail): Promise<{ id: string }> {
  const all = providers();
  const ready = providerOrder().map((n) => all[n]).filter((p) => p.ready);
  if (!ready.length) throw new Error("no email provider is set (UNOSEND_API_KEY, RESEND_API_KEY, BREVO_API_KEY or AWS_SES_*)");
  const now = Date.now();
  // benched ones go last, not out: if every other one fails too, they still get a try
  const tries = [...ready.filter((p) => !((benched.get(p.name) ?? 0) > now)), ...ready.filter((p) => (benched.get(p.name) ?? 0) > now)];
  let last: Error | null = null;
  for (const p of tries) {
    try {
      const r = await p.send(m);
      benched.delete(p.name);
      return r;
    } catch (e) {
      last = e as Error;
      lastRefusal.set(p.name, { at: new Date().toISOString(), error: String((e as Error).message).slice(0, 300) });
      const until = benchUntil((e as Error).message);
      if (until) benched.set(p.name, until);
      console.error(`[mail] ${p.name} refused: ${(e as Error).message}`);
      if (!(e instanceof ProviderError) || !e.retryElsewhere) throw e;
    }
  }
  throw last ?? new Error("email not sent");
}

// the admin check: one short email through each provider on its own, so a broken one shows its own error instead
// of hiding behind the others. Sent to the operator's alert address only.
export async function mailCheck(to: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { order: providerOrder(), from: FROM(), brevoToday: { ...brevoSent, cap: brevoCap() } };
  for (const p of Object.values(providers())) {
    if (!p.ready) {
      out[p.name] = { ready: false };
      continue;
    }
    try {
      const r = await p.send({ to, subject: `Ivyward email check: ${p.name}`, text: `This is a test from Ivyward's email check, sent through ${p.name}. Nothing to do.`, tag: "check" });
      out[p.name] = { ready: true, ok: true, id: r.id };
    } catch (e) {
      out[p.name] = { ready: true, ok: false, error: String((e as Error).message).slice(0, 400), benchedUntil: benched.get(p.name) ? new Date(benched.get(p.name)!).toISOString() : null, lastRefusal: lastRefusal.get(p.name) ?? null };
    }
  }
  return out;
}
