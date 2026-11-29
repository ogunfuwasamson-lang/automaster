import "server-only";

// Ivyward's own email (the daily digest and other notices to the applicant), sent from tryivyward.com. Emails to
// schools never go this way: those go from the applicant's own Gmail (lib/gmail.ts).
// Sign-in emails are sent by Supabase through its own SMTP settings (Authentication > Emails > SMTP).
//
// Two providers, both free tiers, so one running out doesn't stop the mail (29 Nov 2026: Telegram sign-ups passed
// Resend's free 100 a day):
//   Resend (RESEND_API_KEY)  first, when set
//   Brevo  (BREVO_API_KEY)   when Resend isn't set, or refuses for its quota, a rate limit or an outage
// EMAIL_PROVIDER=brevo puts Brevo first.

const FROM = () => process.env.EMAIL_FROM || "Ivyward <hello@tryivyward.com>";
const REPLY_TO = () => process.env.EMAIL_REPLY_TO || undefined;

export const systemMailReady = () => !!(process.env.RESEND_API_KEY || process.env.BREVO_API_KEY);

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
  return status === 429 || status >= 500 || status === 0 || /quota|limit|exceeded|daily|monthly|suspend|unavailable|timeout/i.test(message);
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
        ...(m.unsubscribeUrl ? { headers: { "List-Unsubscribe": `<${m.unsubscribeUrl}>` } } : {}),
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
        ...(m.unsubscribeUrl ? { headers: { "List-Unsubscribe": `<${m.unsubscribeUrl}>` } } : {}),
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

export async function sendSystem(m: Mail): Promise<{ id: string }> {
  const resend = process.env.RESEND_API_KEY;
  const brevo = process.env.BREVO_API_KEY;
  if (!resend && !brevo) throw new Error("no email provider is set (RESEND_API_KEY or BREVO_API_KEY)");
  const order: [string, (m: Mail, k: string) => Promise<{ id: string }>, string | undefined][] =
    process.env.EMAIL_PROVIDER === "brevo"
      ? [["brevo", viaBrevo, brevo], ["resend", viaResend, resend]]
      : [["resend", viaResend, resend], ["brevo", viaBrevo, brevo]];
  const tries = order.filter(([, , key]) => !!key);
  let last: Error | null = null;
  for (const [, send, key] of tries) {
    try {
      return await send(m, key!);
    } catch (e) {
      last = e as Error;
      if (!(e instanceof ProviderError) || !e.retryElsewhere) throw e;
    }
  }
  throw last ?? new Error("email not sent");
}
