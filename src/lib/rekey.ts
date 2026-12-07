import "server-only";
import { admin } from "@/lib/supabase/admin";
import { currentPrefix, decrypt, encrypt, keyState } from "@/lib/crypto";
import { saveAnswers } from "@/lib/vault";

// the daily re-key pass (review S8, lib/crypto). Once TOKEN_ENCRYPTION_V2 is on, it rewrites saved secrets that
// aren't in the current form (v1, or made with the old key) a few hundred a kind a day; and it saves each portal
// login's security answers with the login (they used to be worked out from the key, so a new key would have changed
// them). What's left is stored for Agents and system: when it's all zero, an old key can be removed. Browser sessions
// aren't rewritten: each run saves a new one, and one that can't be opened is dropped (the agents sign in again).

export type RekeyStatus = {
  at: string;
  v2: boolean;
  oldKey: boolean;
  left: { gmail: number; logins: number; payouts: number; answers: number | null }; // answers null: migration 0047 not run
  unreadable: number;
};
export const REKEY_STATUS_KEY = "rekey_status";

type Kind = { table: string; id: string; column: string };
const KINDS: Kind[] = [
  { table: "mail_accounts", id: "user_id", column: "refresh_token_enc" },
  { table: "portal_accounts", id: "id", column: "password_enc" },
  { table: "portal_accounts", id: "id", column: "answers_enc" },
  { table: "creator_banks", id: "creator_id", column: "details_enc" },
];

export async function rekey(batch = 300, now = new Date()): Promise<RekeyStatus> {
  const db = admin();
  const { v2, oldKey } = keyState();
  const prefix = currentPrefix(); // null while v2 is off: nothing to rewrite
  let unreadable = 0;

  if (prefix) {
    for (const k of KINDS) {
      const { data, error } = await db.from(k.table).select(`${k.id}, ${k.column}`).not(k.column, "is", null).not(k.column, "like", `${prefix}%`).limit(batch);
      if (error) continue; // answers_enc before migration 0047
      for (const row of (data ?? []) as unknown as Record<string, string>[]) {
        const blob = row[k.column];
        let plain: string;
        try {
          plain = decrypt(blob);
        } catch {
          unreadable++;
          continue;
        }
        // only if nobody changed it meanwhile
        await db.from(k.table).update({ [k.column]: encrypt(plain) }).eq(k.id, row[k.id]).eq(k.column, blob);
      }
    }
    // payouts not yet sent keep the payout details as they were at the request
    const { data: pending } = await db.from("creator_withdrawals").select("id, bank").eq("status", "pending").not("bank->>details_enc", "like", `${prefix}%`).limit(batch);
    for (const w of pending ?? []) {
      const bank = (w.bank ?? {}) as Record<string, unknown>;
      if (typeof bank.details_enc !== "string") continue;
      try {
        await db.from("creator_withdrawals").update({ bank: { ...bank, details_enc: encrypt(decrypt(bank.details_enc)) } }).eq("id", w.id).eq("status", "pending");
      } catch {
        unreadable++;
      }
    }
  }

  // every login's answers saved with it
  const { data: bare, error: noColumn } = await db.from("portal_accounts").select("id, portal_host, login_email").is("answers_enc", null).limit(batch);
  if (!noColumn) for (const l of bare ?? []) await saveAnswers(l.id as string, l.portal_host as string, l.login_email as string);

  // what's left
  const left = async (table: string, column: string) => {
    if (!prefix) return 0;
    const { count } = await db.from(table).select(column, { count: "exact", head: true }).not(column, "is", null).not(column, "like", `${prefix}%`);
    return count ?? 0;
  };
  const [gmail, passwords, answersOld, payouts, answersMissing] = await Promise.all([
    left("mail_accounts", "refresh_token_enc"),
    left("portal_accounts", "password_enc"),
    left("portal_accounts", "answers_enc").catch(() => 0),
    prefix ? db.from("creator_withdrawals").select("id", { count: "exact", head: true }).eq("status", "pending").not("bank->>details_enc", "like", `${prefix}%`).then((r) => r.count ?? 0) : Promise.resolve(0),
    db.from("portal_accounts").select("id", { count: "exact", head: true }).is("answers_enc", null),
  ]);
  const bankLeft = await left("creator_banks", "details_enc");
  const status: RekeyStatus = {
    at: now.toISOString(),
    v2,
    oldKey,
    left: { gmail, logins: passwords + answersOld + bankLeft, payouts, answers: answersMissing.error ? null : (answersMissing.count ?? 0) },
    unreadable,
  };
  await db.from("billing_settings").upsert({ key: REKEY_STATUS_KEY, value: JSON.stringify(status) });
  return status;
}

// the Encryption tile on Agents and system: short, with the detail in its tooltip
export function rekeySummary(s: RekeyStatus | null): { text: string; detail: string; tone?: "go" | "signal" } {
  if (!s) return { text: "Not checked yet", detail: "The re-key pass runs daily at 08:00 UTC." };
  const old = s.left.gmail + s.left.logins + s.left.payouts;
  const answers = s.left.answers;
  const detail = [
    `${s.left.gmail} Gmail tokens, ${s.left.logins} logins and payout details, ${s.left.payouts} pending payouts to rewrite`,
    answers === null ? "login answers can't be saved until migration 0047 runs" : `${answers} logins without saved answers`,
    s.unreadable ? `${s.unreadable} unreadable` : "",
    `checked ${s.at.slice(0, 16).replace("T", " ")} UTC`,
  ]
    .filter(Boolean)
    .join("; ");
  if (answers === null) return { text: `${s.v2 ? "v2" : "v1"} · run migration 0047`, detail, tone: s.oldKey ? "signal" : undefined };
  if (!s.v2) return answers ? { text: `v1 · saving answers (${answers} left)`, detail } : { text: "v1 · ready for v2", detail, tone: s.oldKey ? "signal" : "go" };
  if (old || answers) return { text: `v2 · ${old + answers} to rewrite`, detail, tone: s.oldKey ? "signal" : undefined };
  return { text: s.oldKey ? "v2 · old key can go" : "v2 · current", detail, tone: "go" };
}
