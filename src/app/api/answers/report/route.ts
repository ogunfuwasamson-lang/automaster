import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { alert } from "@/lib/alerts";
import { REPORT_WHERE, REPORT_WHY, type ReportWhere, type ReportWhy } from "@/lib/answer-reports";
import { refuse, write } from "@/lib/app/write";
import { logEvent } from "@/lib/events";
import { RateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";

// "report this answer", on the website and in both apps. an app that answers with AI has to let people say an answer was
// offensive without leaving it (Google Play's AI-generated content rule). the answer is kept as they saw it, because the
// next one would be written afresh. the operator's email says that there is one, never what it said
const Report = z.object({
  why: z.enum(REPORT_WHY.map((w) => w.id) as [ReportWhy, ...ReportWhy[]]),
  where: z.enum(Object.keys(REPORT_WHERE) as [ReportWhere, ...ReportWhere[]]).default("other"),
  text: z.string().trim().max(6000).default(""),
  note: z.string().trim().max(1000).optional(),
}).refine((r) => !!r.text || !!r.note); // about something: the answer, or their own words for it
const limit = new RateLimiter(20, 3600_000);

export const POST = (req: NextRequest) =>
  write(req, Report, async ({ user }, r) => {
    if (!limit.take(user.id)) return refuse("You've sent a lot of reports. Wait an hour, then try again.", 429, "rate");
    await logEvent({ userId: user.id, actor: "user", action: "answer.reported", context: { why: r.why, where: r.where, text: r.text, note: r.note || null } });
    await alert(`answer.reported:${r.why}`, "Someone reported an AI answer", { why: REPORT_WHY.find((w) => w.id === r.why)!.label, where: REPORT_WHERE[r.where], "to read it": "admin > Agents and system" });
    return { ok: true };
  });
