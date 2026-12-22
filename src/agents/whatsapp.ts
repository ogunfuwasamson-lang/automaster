import "server-only";
import type { Handler } from "./index";
import { replyWithAi, sendFollowup } from "@/lib/whatsapp-server";
import { finishSetup, saveMedia, type Media } from "@/lib/whatsapp-onboard";

// WhatsApp work that can't wait inside the webhook (api/whatsapp/webhook answers Meta within seconds):
// - reply: Ivyward AI answers their message, in the same conversation as the dashboard's chat, while the 24-hour
//   window is open
// - media: a file they sent is downloaded from Meta, saved to their documents and read by the agents
// - finish: setup in the chat is done: the agents start and the shortlist comes back in the chat
// - followup: one message with their next step while the 24-hour window is open (dryRun: compose only)
export const whatsapp: Record<string, Handler> = {
  "whatsapp.reply": async (job) => {
    const p = job.payload as { text?: string; messageId?: string };
    // no message id is fine: "no cv" starts the questions itself, with nothing to quote (it was skipped here, so the
    // questions it promised never came)
    if (!p.text) return { skipped: "nothing to answer" };
    return { result: await replyWithAi(job.user_id, p.text, p.messageId ?? "") };
  },
  "whatsapp.media": async (job) => {
    const p = job.payload as { media?: Media; kind?: string | null; setup?: boolean };
    if (!p.media?.id) return { skipped: "no file" };
    return { result: await saveMedia(job.user_id, { media: p.media, kind: p.kind ?? null, setup: !!p.setup }) };
  },
  "whatsapp.finish": async (job) => ({ result: await finishSetup(job.user_id) }),
  // the templates Ivyward defines (lib/whatsapp-rules TEMPLATE_DEFS): each one Meta doesn't have yet is submitted for
  // review, and the list comes back with every template's status
  "whatsapp.templates": async () => {
    const { status, submitTemplate } = await import("@/lib/whatsapp");
    const { TEMPLATE_DEFS } = await import("@/lib/whatsapp-rules");
    const before = await status();
    const have = new Set(Array.isArray(before.templates) ? before.templates.map((t) => t.name) : []);
    const submitted: Record<string, unknown> = {};
    for (const t of TEMPLATE_DEFS) if (!have.has(t.name)) submitted[t.name] = await submitTemplate(t).catch((e) => ({ error: String(e).slice(0, 300) }));
    return { result: { submitted, templates: Array.isArray(before.templates) ? before.templates : before.templates } };
  },
  "whatsapp.followup": async (job) => ({ result: await sendFollowup(job.user_id, { dryRun: !!(job.payload as { dryRun?: boolean }).dryRun }) }),
  // a written application to read and sign here (lib/whatsapp-sign): the PDF and the Sign / Change something buttons,
  // only while their 24 hours are open
  "whatsapp.offer_sign": async (job) => {
    const p = job.payload as { applicationId?: string };
    if (!p.applicationId) return { skipped: "no application" };
    const { offerIfOpen } = await import("@/lib/whatsapp-sign");
    return { result: (await offerIfOpen(job.user_id, p.applicationId)) ? "offered" : "not offered (window closed, not linked or not ready)" };
  },
};
