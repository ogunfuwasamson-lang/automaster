import { NextResponse, type NextRequest } from "next/server";
import { fromTelegram, handleTelegram, type Update } from "@/lib/telegram";

export const runtime = "nodejs";
export const maxDuration = 60;

// what people send Ivyward's Telegram bot, or tap in it. Telegram proves itself with the word lib/telegram gave it. always
// answered 200 once it's really Telegram: anything else makes Telegram send the same message again and again
export async function POST(req: NextRequest) {
  if (!fromTelegram(req.headers.get("x-telegram-bot-api-secret-token"))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const u = (await req.json().catch(() => null)) as Update | null;
  if (u) await handleTelegram(u);
  return NextResponse.json({ ok: true });
}
