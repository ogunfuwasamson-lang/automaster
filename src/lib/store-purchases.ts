import "server-only";
import { afterPayment, recordPayment } from "@/lib/billing";
import { noteFailure } from "@/lib/caught";
import { CREDITS } from "@/lib/credit-prices";
import { logEvent } from "@/lib/events";
import { showEmail } from "@/lib/show-account";
import { admin } from "@/lib/supabase/admin";

// credits and Pro bought in the phone apps, whichever store sold them. lib/apple-store and lib/google-store check a
// purchase with the store itself; what it's worth and whose it is are decided here, once, the same for both
//
// both stores' rules: credits bought in an app don't expire. (the website's pack lasts 30 days.) Pro's credits are the
// month's, like the website's

export type StoreName = "apple" | "google";
export type StorePurchase = {
  store: StoreName;
  id: string; // this payment's own number: a renewal has a new one
  original: string; // what a subscription's renewals share
  user: string | null; // the account it was bought for, as the app told the store
  product: string;
  kind: "pack" | "pro";
  renewal: boolean;
  environment: string;
  test: boolean; // bought with a test card: nobody paid
  amount: number;
  currency: string | null;
  at: number;
  expires: number | null;
  raw: unknown;
};
export type Bought = { ok: true; state: "new" | "already"; kind: "pack" | "pro" } | { ok: false; error: string; code: "other_account" | "test" | "refunded" | "unknown" | "waiting" };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86_400_000;

// purchases made while testing cost nothing, so they only count for the accounts that test: the stores' reviewers and
// Ivyward's own staff
async function mayTest(userId: string): Promise<boolean> {
  const { data } = await admin().from("profiles").select("email, is_admin").eq("id", userId).maybeSingle();
  const email = String(data?.email ?? "").toLowerCase();
  return !!data?.is_admin || (!!email && email === showEmail());
}

// whose purchase it is: the account named with it, or the one an earlier payment of the same subscription went to
export async function ownerOf(p: Pick<StorePurchase, "user" | "original">, by?: string): Promise<string | null> {
  if (p.user && UUID.test(p.user)) return p.user.toLowerCase();
  const { data } = await admin().from("store_purchases").select("user_id").eq("original_id", p.original).not("user_id", "is", null).limit(1).maybeSingle();
  return (data?.user_id as string | null) ?? by ?? null;
}

// a purchase the store has vouched for. by: who is signed in to the app; absent when the store's server tells us
export async function keepPurchase(p: StorePurchase, by?: string): Promise<Bought> {
  const userId = await ownerOf(p, by);
  if (!userId) return { ok: false, error: "We couldn't tell which account that purchase is for.", code: "unknown" };
  // bought for one account, and someone else is signed in now: it stays with the account that bought it
  if (by && by !== userId) return { ok: false, error: "That was bought with another Ivyward account. Sign in to it to use the credits.", code: "other_account" };
  if (p.test && !(await mayTest(userId))) return { ok: false, error: "That was a test purchase, so no credits were added.", code: "test" };

  const row = { transaction_id: p.id, store: p.store, original_id: p.original, user_id: userId, product: p.product, kind: p.kind, environment: p.environment, amount: p.amount, currency: p.currency, purchased_at: new Date(p.at).toISOString(), expires_at: p.expires ? new Date(p.expires).toISOString() : null };
  const { error } = await admin().from("store_purchases").upsert(row, { onConflict: "transaction_id", ignoreDuplicates: true });
  if (error) throw new Error(`purchase ${p.id} wasn't saved: ${error.message}`);
  // a few days past the month, as on the website, so a renewal that arrives late never drops them to the free plan
  const until = p.kind === "pro" ? new Date((p.expires ?? p.at + 31 * DAY) + 3 * DAY) : undefined;
  // a month that's already over (an old purchase, restored): on record, with nothing left to give
  if (until && until.getTime() < Date.now()) return { ok: true, state: "already", kind: p.kind };
  const state = await recordPayment({
    ref: `${p.store}:${p.id}`,
    userId,
    kind: p.kind === "pro" && p.renewal ? "renewal" : p.kind,
    amount: p.amount,
    currency: p.currency,
    raw: p.raw,
    ...(p.kind === "pack" ? { credits: CREDITS.pack, source: "pack" as const } : { credits: CREDITS.pro, source: "pro" as const, expires: until, proUntil: until }),
  });
  if (state === "already") return { ok: true, state, kind: p.kind };
  await afterPayment({ userId, kind: p.kind, amount: p.amount, currency: p.currency, healed: state === "healed" });
  return { ok: true, state: "new", kind: p.kind };
}

// the store gave the money back: what's left of the credits goes too, once
export async function refundStore(store: StoreName, id: string): Promise<boolean> {
  const db = admin();
  const { data, error } = await db.rpc("store_refund", { txn: id });
  if (error) throw new Error(`refund ${id}: ${error.message}`);
  if (!data) return false;
  // a creator is paid for a first pack that stays bought (lib/creators)
  await db.rpc("creator_pack_refunded", { ref: `${store}:${id}` }).then(undefined, (e) => noteFailure("payments", e));
  const { data: row } = await db.from("store_purchases").select("user_id, product").eq("transaction_id", id).maybeSingle();
  if (row?.user_id) await logEvent({ userId: row.user_id as string, actor: "system", action: "billing.refunded", context: { store, product: row.product } }).catch(() => "");
  return true;
}

// they turned the renewal off (or on again) with the store: Pro runs to the end of the month they paid for
export async function renewalSet(original: string, renews: boolean): Promise<"will end" | "renews" | "ignored"> {
  const { data } = await admin().from("store_purchases").select("user_id").eq("original_id", original).not("user_id", "is", null).limit(1).maybeSingle();
  if (!data) return "ignored";
  const { error } = await admin().from("profiles").update({ plan_cancelled_at: renews ? null : new Date().toISOString() }).eq("id", data.user_id as string).is("bachs_subscription", null);
  if (error) throw new Error(`renewal change: ${error.message}`);
  return renews ? "renews" : "will end";
}
