import "server-only";
import { BUNDLE, openStoreNote } from "@/lib/apple-keys";
import { afterPayment, recordPayment } from "@/lib/billing";
import { noteFailure } from "@/lib/caught";
import { CREDITS } from "@/lib/credit-prices";
import { logEvent } from "@/lib/events";
import { admin } from "@/lib/supabase/admin";

// credits and Pro bought in the iPhone app. the app shows Apple's own price and buys with StoreKit; Apple signs what was
// bought, and that signed note comes here twice: from the app at once, and from Apple's server soon after (which also
// brings renewals and refunds). whichever comes first counts, once (record_payment)
//
// App Store rule 3.1.1: credits bought in the app don't expire. (the website's pack lasts 30 days.) Pro's credits are the
// month's, like the website's

export type Transaction = {
  bundleId: string;
  productId: string;
  transactionId: string;
  originalTransactionId: string;
  appAccountToken?: string; // the account it was bought for: the app puts the user's id here
  environment: "Production" | "Sandbox" | "Xcode" | "LocalTesting";
  purchaseDate: number;
  expiresDate?: number;
  revocationDate?: number;
  price?: number; // in thousandths
  currency?: string;
  inAppOwnershipType?: string;
  transactionReason?: "PURCHASE" | "RENEWAL";
};

export const PRODUCTS = { credits: "credits.60", pro: "pro.monthly" } as const;
export const productIds = () => Object.values(PRODUCTS).map((p) => `${BUNDLE()}.${p}`);
export function kindOf(productId: string): "pack" | "pro" | null {
  const p = productId.startsWith(`${BUNDLE()}.`) ? productId.slice(BUNDLE().length + 1) : "";
  return p === PRODUCTS.credits ? "pack" : p === PRODUCTS.pro ? "pro" : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86_400_000;

// purchases made while testing cost nothing, so they only count for the accounts that test: the App Store's reviewers
// and Ivyward's own staff
async function mayTest(userId: string): Promise<boolean> {
  const { data } = await admin().from("profiles").select("email, is_admin").eq("id", userId).maybeSingle();
  const email = String(data?.email ?? "").toLowerCase();
  return !!data?.is_admin || (!!email && email === (process.env.APP_REVIEW_EMAIL ?? "").trim().toLowerCase());
}

export type Bought = { ok: true; state: "new" | "already"; kind: "pack" | "pro" } | { ok: false; error: string; code: "other_account" | "test" | "refunded" | "unknown" };

// the signed note is already checked. by: who is signed in to the app; absent when Apple's server tells us
export async function applyPurchase(t: Transaction, by?: string): Promise<Bought> {
  const kind = kindOf(t.productId);
  if (t.bundleId !== BUNDLE() || !kind) return { ok: false, error: "That purchase isn't one of Ivyward's.", code: "unknown" };
  const db = admin();
  let userId = t.appAccountToken && UUID.test(t.appAccountToken) ? t.appAccountToken.toLowerCase() : null;
  if (!userId) {
    const { data } = await db.from("store_purchases").select("user_id").eq("original_id", t.originalTransactionId).not("user_id", "is", null).limit(1).maybeSingle();
    userId = (data?.user_id as string | null) ?? by ?? null;
  }
  if (!userId) return { ok: false, error: "We couldn't tell which account that purchase is for.", code: "unknown" };
  // bought for one account, and someone else is signed in now: it stays with the account that bought it
  if (by && by !== userId) return { ok: false, error: "That was bought with another Ivyward account. Sign in to it to use the credits.", code: "other_account" };
  if (t.revocationDate) {
    await refundPurchase(t);
    return { ok: false, error: "Apple refunded that purchase.", code: "refunded" };
  }
  if (t.environment !== "Production" && !(await mayTest(userId))) return { ok: false, error: "That was a test purchase, so no credits were added.", code: "test" };

  const amount = (t.price ?? 0) / 1000;
  const row = { transaction_id: t.transactionId, store: "apple", original_id: t.originalTransactionId, user_id: userId, product: t.productId, kind, environment: t.environment, amount, currency: t.currency ?? null, purchased_at: new Date(t.purchaseDate).toISOString(), expires_at: t.expiresDate ? new Date(t.expiresDate).toISOString() : null };
  const { error } = await db.from("store_purchases").upsert(row, { onConflict: "transaction_id", ignoreDuplicates: true });
  if (error) throw new Error(`purchase ${t.transactionId} wasn't saved: ${error.message}`);
  const renewal = kind === "pro" && t.transactionId !== t.originalTransactionId;
  // a few days past the month, as on the website, so a renewal that arrives late never drops them to the free plan
  const until = kind === "pro" ? new Date((t.expiresDate ?? t.purchaseDate + 31 * DAY) + 3 * DAY) : undefined;
  // a month that's already over (an old purchase, restored): on record, with nothing left to give
  if (until && until.getTime() < Date.now()) return { ok: true, state: "already", kind };
  const state = await recordPayment({
    ref: `apple:${t.transactionId}`,
    userId,
    kind: renewal ? "renewal" : kind,
    amount,
    currency: t.currency ?? null,
    raw: { store: "apple", transaction: t },
    ...(kind === "pack" ? { credits: CREDITS.pack, source: "pack" as const } : { credits: CREDITS.pro, source: "pro" as const, expires: until, proUntil: until }),
  });
  if (state === "already") return { ok: true, state, kind };
  await afterPayment({ userId, kind, amount, currency: t.currency ?? null, healed: state === "healed" });
  return { ok: true, state: "new", kind };
}

export async function refundPurchase(t: Transaction): Promise<boolean> {
  const db = admin();
  const { data, error } = await db.rpc("store_refund", { txn: t.transactionId });
  if (error) throw new Error(`refund ${t.transactionId}: ${error.message}`);
  if (!data) return false;
  // a creator is paid for a first pack that stays bought (lib/creators)
  await db.rpc("creator_pack_refunded", { ref: `apple:${t.transactionId}` }).then(undefined, (e) => noteFailure("payments", e));
  const { data: row } = await db.from("store_purchases").select("user_id").eq("transaction_id", t.transactionId).maybeSingle();
  if (row?.user_id) await logEvent({ userId: row.user_id as string, actor: "system", action: "billing.refunded", context: { store: "apple", product: t.productId } }).catch(() => "");
  return true;
}

type Note = { notificationType: string; subtype?: string; data?: { bundleId?: string; signedTransactionInfo?: string; signedRenewalInfo?: string } };

// what Apple's server tells us (App Store Server Notifications, version 2). throws when something couldn't be saved, so
// the route answers 500 and Apple sends it again
export async function storeNotice(signedPayload: string, roots?: Buffer[]): Promise<string> {
  const n = openStoreNote<Note>(signedPayload, roots);
  if (n.notificationType === "TEST") return "test";
  if (n.data?.bundleId !== BUNDLE() || !n.data.signedTransactionInfo) return "ignored";
  const t = openStoreNote<Transaction>(n.data.signedTransactionInfo, roots);
  switch (n.notificationType) {
    case "SUBSCRIBED":
    case "DID_RENEW":
    case "ONE_TIME_CHARGE":
    case "OFFER_REDEEMED":
    case "REFUND_REVERSED": {
      const r = await applyPurchase(t);
      return r.ok ? r.state : r.code;
    }
    case "REFUND":
    case "REVOKE":
      return (await refundPurchase(t)) ? "refunded" : "already";
    case "DID_CHANGE_RENEWAL_STATUS": {
      // they turned the renewal off (or on again) in their iPhone's settings: Pro runs to the end of the month they paid for
      const { data } = await admin().from("store_purchases").select("user_id").eq("original_id", t.originalTransactionId).not("user_id", "is", null).limit(1).maybeSingle();
      if (!data) return "ignored";
      const { error } = await admin().from("profiles").update({ plan_cancelled_at: n.subtype === "AUTO_RENEW_DISABLED" ? new Date().toISOString() : null }).eq("id", data.user_id as string).is("bachs_subscription", null);
      if (error) throw new Error(`renewal change: ${error.message}`);
      return n.subtype === "AUTO_RENEW_DISABLED" ? "will end" : "renews";
    }
    default:
      return "ignored"; // expired, billing retry, price changes: the paid-until date already says when Pro ends
  }
}

// Pro bought in the App Store that's still running: only the person can stop it, in their iPhone's settings
export async function applePro(userId: string): Promise<string | null> {
  const { data } = await admin().from("store_purchases").select("expires_at").eq("user_id", userId).eq("store", "apple").eq("kind", "pro").is("refunded_at", null).gt("expires_at", new Date().toISOString()).order("expires_at", { ascending: false }).limit(1).maybeSingle();
  return (data?.expires_at as string | null) ?? null;
}
