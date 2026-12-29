import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { cleanSchool } from "@/lib/match-rules";
import { matchesFor } from "@/lib/matches";
import { openScholarships } from "@/lib/open-scholarships";
import { RateLimiter } from "@/lib/rate-limit";
import { SITE } from "@/lib/site";
import { awardsMessage, matchesMessage, onTap, onText, originFor, sorry, type Person, type Say, type Turn } from "@/lib/telegram-flow";

// Ivyward's Telegram bot (the conversation is lib/telegram-flow). its token comes from @BotFather and is set by the
// founder as TELEGRAM_BOT_TOKEN; without it, all of this is off. what we keep is one row per chat (telegram_people):
// the answers, and which ad they came from. never a name, a username or a phone number.
const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
export const telegramReady = () => /^\d+:[\w-]{20,}$/.test(TOKEN());

// Telegram sends this word back with every message, so we know it's Telegram. made from the token: nothing more to save
const secret = () => createHmac("sha256", TOKEN()).update("ivyward telegram webhook").digest("base64url");
export function fromTelegram(header: string | null): boolean {
  if (!telegramReady() || !header) return false;
  const want = Buffer.from(secret());
  const got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}

async function call<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  // an error here never carries the address: the token is part of it
  const res = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  if (!json?.ok) throw new Error(`telegram ${method}: ${json?.description ?? "no answer"}`);
  return json.result as T;
}

const shown = (s: Say) => ({
  text: s.text, // under 4,096 characters by its parts (tests/telegram.test.ts): cutting it here could cut a tag in half
  parse_mode: "HTML",
  link_preview_options: { is_disabled: true },
  reply_markup: { inline_keyboard: s.buttons.map((row) => row.map((b) => (b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data }))) },
});
const send = (chat: number, s: Say) => call("sendMessage", { chat_id: chat, ...shown(s) });

async function read(chat: number): Promise<Person | null> {
  const { data, error } = await admin().from("telegram_people").select("source, level, fields, regions, step").eq("chat_id", chat).maybeSingle();
  if (error) throw new Error(`telegram_people: ${error.message}`);
  return data as Person | null;
}
async function save(chat: number, p: Person): Promise<void> {
  const { error } = await admin().from("telegram_people").upsert({ chat_id: chat, ...p, last_at: new Date().toISOString() });
  if (error) throw new Error(`telegram_people: ${error.message}`);
}
async function forget(chat: number): Promise<void> {
  const { error } = await admin().from("telegram_people").delete().eq("chat_id", chat);
  if (error) throw new Error(`telegram_people: ${error.message}`);
}

type Chat = { id: number; type: string };
export type Update = {
  message?: { chat: Chat; text?: string; caption?: string };
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: Chat } };
  my_chat_member?: { chat: Chat; new_chat_member?: { status?: string } };
};

// one person can't keep the search busy: 40 messages or taps a minute
const pace = new RateLimiter(40, 60_000);

export async function handleTelegram(u: Update): Promise<void> {
  // they blocked the bot: what we kept goes
  if (u.my_chat_member) {
    if (u.my_chat_member.chat.type === "private" && u.my_chat_member.new_chat_member?.status === "kicked") await forget(u.my_chat_member.chat.id);
    return;
  }
  const tap = u.callback_query;
  const chat = tap?.message?.chat ?? u.message?.chat;
  if (!chat || chat.type !== "private") return; // it talks to one person at a time, not in groups
  if (!pace.take(String(chat.id))) return;

  let was: Person | null = null;
  try {
    was = await read(chat.id);
    const turn: Turn = tap ? onTap(was, tap.data ?? "") : onText(was, u.message?.text ?? u.message?.caption ?? "");
    // the button stops spinning, whatever happens next
    if (tap) await call("answerCallbackQuery", { callback_query_id: tap.id, ...(turn.toast ? { text: turn.toast } : {}) }).catch(() => {});
    if (turn.forget) await forget(chat.id);
    else await save(chat.id, turn.person);
    if (turn.replace) {
      // an old message can't be changed any more: say it again instead
      const put = await call("editMessageText", { chat_id: chat.id, message_id: tap?.message?.message_id, ...shown(turn.replace) }).then(
        () => true,
        (e: Error) => /not modified/i.test(e.message),
      );
      if (!put) await send(chat.id, turn.replace);
    }
    if (turn.say) await send(chat.id, turn.say);
    if (turn.awards) {
      const o = originFor(turn.awards);
      await send(chat.id, awardsMessage(turn.person, turn.awards, openScholarships(o?.name, [])));
    }
    if (turn.find) {
      const { level, fields, regions } = turn.person;
      const found = await matchesFor({ level, fields, regions });
      await send(chat.id, matchesMessage(turn.person, found.map((m) => ({ ...m, school: cleanSchool(m.school) }))));
      await counted(chat.id);
    }
  } catch (e) {
    console.error("telegram update failed", e instanceof Error ? e.message : e);
    await send(chat.id, sorry(was)).catch(() => {});
  }
}

// how many times they've been shown matches: the number an ad is judged by. a miss here is nobody's problem
async function counted(chat: number): Promise<void> {
  const { data } = await admin().from("telegram_people").select("searches").eq("chat_id", chat).maybeSingle();
  if (data) await admin().from("telegram_people").update({ searches: (data.searches as number) + 1 }).eq("chat_id", chat);
}

// the founder's words (29 dec 2026): it doesn't only find, it helps them apply, up to their first day in school.
// Telegram's limits: 120 characters for the first, 512 for the second
export const ABOUT = "Ivyward AI helps you study abroad, from your first application to your first day in school.";
export const DESCRIPTION =
  "Ivyward AI helps you study abroad, from your first application to your first day in school.\n\nIt finds programmes and scholarships that fit you, helps you write your essays and fill in the application forms, then helps with your visa and your move. You check and sign before anything is sent.\n\nPress Start: three quick questions, and you see programmes that fit. It's free.";
const COMMANDS = [
  { command: "match", description: "Find programmes that fit you" },
  { command: "scholarships", description: "Scholarships your passport can apply for" },
  { command: "help", description: "What Ivyward does" },
  { command: "stop", description: "Delete what you told the bot" },
];

// once an hour (api/worker): Telegram knows where to send messages, and the bot's page says what it does. a new token
// therefore starts working by itself, with nobody typing it anywhere else
export async function keepTelegram(): Promise<boolean> {
  if (!TOKEN()) return false; // no bot here
  // a token pasted with something missing or something extra would otherwise look like no bot at all
  if (!telegramReady()) throw new Error("TELEGRAM_BOT_TOKEN doesn't look like a token from @BotFather: digits, a colon, then letters");
  await call("setWebhook", { url: `${SITE.url}/api/telegram/webhook`, secret_token: secret(), allowed_updates: ["message", "callback_query", "my_chat_member"] });
  // each is looked at by itself: with the first one already typed in @BotFather, the other two were never filled in
  // (29 dec 2026), and Telegram takes no ad for a bot without its "about" text
  const [said, about, menu] = await Promise.all([
    call<{ description?: string }>("getMyDescription"),
    call<{ short_description?: string }>("getMyShortDescription"),
    call<{ command: string; description: string }[]>("getMyCommands"),
  ]);
  if (said.description !== DESCRIPTION) await call("setMyDescription", { description: DESCRIPTION });
  if (about.short_description !== ABOUT) await call("setMyShortDescription", { short_description: ABOUT });
  if (menu.map((c) => `${c.command} ${c.description}`).join() !== COMMANDS.map((c) => `${c.command} ${c.description}`).join()) await call("setMyCommands", { commands: COMMANDS });
  return true;
}
