import "server-only";
import { createHash } from "node:crypto";
import { noteFailure } from "@/lib/caught";
import { productKind } from "@/lib/apple-store";
import { account, googlePass, PACKAGE } from "@/lib/google-keys";
import { keepPurchase, ownerOf, refundStore, renewalSet, type Bought } from "@/lib/store-purchases";
import { admin } from "@/lib/supabase/admin";

// credits and Pro bought in the Android app with Google Play. the phone hands us a purchase's token, which proves nothing
// by itself: Google is asked about it, here, every time. Google also tells us itself when something happens to a purchase
// (Real-time developer notifications): that message is only a nudge to ask again
//
// Google gives the money back after three days if a purchase was never marked as delivered, so that's done here as soon as
// the credits are in, not left to a phone that may have gone offline

const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";
export const googleStoreReady = () => !!account();

export class GoogleAway extends Error {}

async function google<T>(path: string, body?: object): Promise<T | null> {
  const r = await fetch(`${API}/${PACKAGE()}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${await googlePass(SCOPE)}`, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  }).catch((e) => {
    throw new GoogleAway(`Google Play didn't answer: ${String(e)}`);
  });
  if (r.status === 404 || r.status === 410 || r.status === 400) return null; // no such purchase
  if (!r.ok) throw new GoogleAway(`Google Play said ${r.status}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : {}) as T;
}

type Item = { purchaseTimeMillis?: string; purchaseState?: number; consumptionState?: number; acknowledgementState?: number; orderId?: string; purchaseType?: number; obfuscatedExternalAccountId?: string };
type Ids = { obfuscatedExternalAccountId?: string };
export type Sub = {
  startTime?: string;
  subscriptionState?: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: Ids;
  outOfAppPurchaseContext?: { expiredExternalAccountIdentifiers?: Ids };
  lineItems?: { productId?: string; expiryTime?: string; latestSuccessfulOrderId?: string; autoRenewingPlan?: { autoRenewEnabled?: boolean } }[];
};
type Order = { orderId?: string; state?: string; createTime?: string; total?: { currencyCode?: string; units?: string; nanos?: number } };

const order = (id: string) => google<Order>(`orders/${encodeURIComponent(id)}`);
// what was paid, for our own books. a purchase never waits on it
async function paid(id: string | undefined): Promise<{ amount: number; currency: string | null; at: number | null }> {
  const o = id ? await order(id).catch(() => null) : null;
  return { amount: o?.total ? Number(o.total.units ?? 0) + (o.total.nanos ?? 0) / 1e9 : 0, currency: o?.total?.currencyCode ?? null, at: o?.createTime ? Date.parse(o.createTime) : null };
}
const UNKNOWN: Bought = { ok: false, error: "Google Play doesn't know that purchase.", code: "unknown" };
const WAITING: Bought = { ok: false, error: "Google is still waiting for the payment. Your credits arrive as soon as it's confirmed.", code: "waiting" };
const REFUNDED: Bought = { ok: false, error: "Google refunded that purchase.", code: "refunded" };

// by: who is signed in to the app; absent when Google's server tells us
export async function applyGoogle(p: { product: string; token: string }, by?: string): Promise<Bought> {
  const kind = productKind(p.product);
  if (!kind) return { ok: false, error: "That purchase isn't one of Ivyward's.", code: "unknown" };
  return kind === "pack" ? applyPack(p, by) : applyPro(p.token, by);
}

async function applyPack(p: { product: string; token: string }, by?: string): Promise<Bought> {
  const at = `purchases/products/${encodeURIComponent(p.product)}/tokens/${encodeURIComponent(p.token)}`;
  const i = await google<Item>(at);
  if (!i) return UNKNOWN;
  // a purchase made with a promo code has no order: its token names it, shortened
  const id = i.orderId || `token:${createHash("sha256").update(p.token).digest("hex").slice(0, 40)}`;
  if (i.purchaseState === 2) return WAITING;
  if (i.purchaseState !== 0) {
    await refundStore("google", id);
    return REFUNDED;
  }
  const money = await paid(i.orderId);
  const r = await keepPurchase({ store: "google", id, original: id, user: i.obfuscatedExternalAccountId ?? null, product: p.product, kind: "pack", renewal: false, environment: i.purchaseType === 0 ? "Test" : "Production", test: i.purchaseType === 0, amount: money.amount, currency: money.currency, at: Number(i.purchaseTimeMillis ?? Date.now()), expires: null, raw: { store: "google", purchase: i } }, by);
  // delivered: it can be bought again. if this fails the phone hands it in once more the next time it opens
  if (r.ok && i.consumptionState !== 1) await google(`${at}:consume`, {}).catch((e) => noteFailure("payments", e));
  return r;
}

const LIVE = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"];
const readSub = (token: string) => google<Sub>(`purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`);
// "GPA.1234-…..2" is the second renewal of "GPA.1234-…"
const isRenewal = (orderId: string) => /\.\.\d+$/.test(orderId);

async function applyPro(token: string, by?: string, had?: Sub | null): Promise<Bought> {
  const s = had ?? (await readSub(token));
  const line = s?.lineItems?.find((l) => productKind(l.productId ?? "") === "pro");
  if (!s || !line) return UNKNOWN;
  if (s.subscriptionState === "SUBSCRIPTION_STATE_PENDING") return WAITING;
  if (!LIVE.includes(s.subscriptionState ?? "") || !line.latestSuccessfulOrderId) return { ok: false, error: "That subscription has ended.", code: "unknown" };
  // the account it was bought for. one started again from Google Play's own pages names it in another place, or only by the
  // subscription it follows
  const user = s.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? s.outOfAppPurchaseContext?.expiredExternalAccountIdentifiers?.obfuscatedExternalAccountId ?? (s.linkedPurchaseToken ? await ownerOf({ user: null, original: s.linkedPurchaseToken }) : null);
  const money = await paid(line.latestSuccessfulOrderId);
  const r = await keepPurchase(
    {
      store: "google",
      id: line.latestSuccessfulOrderId,
      original: token, // a subscription keeps its token when it renews, and with it we can stop it (cancelGooglePro)
      user,
      product: line.productId!,
      kind: "pro",
      renewal: isRenewal(line.latestSuccessfulOrderId),
      environment: s.testPurchase ? "Test" : "Production",
      test: !!s.testPurchase,
      amount: money.amount,
      currency: money.currency,
      at: money.at ?? Date.parse(s.startTime ?? new Date().toISOString()),
      expires: line.expiryTime ? Date.parse(line.expiryTime) : null,
      raw: { store: "google", subscription: s },
    },
    by,
  );
  if (r.ok && s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING") await google(`purchases/subscriptions/${encodeURIComponent(line.productId!)}/tokens/${encodeURIComponent(token)}:acknowledge`, {}).catch((e) => noteFailure("payments", e));
  return r;
}

type Nudge = {
  packageName?: string;
  testNotification?: object;
  oneTimeProductNotification?: { notificationType?: number; purchaseToken?: string; sku?: string };
  subscriptionNotification?: { notificationType?: number; purchaseToken?: string };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string };
};

// what Google Play's server tells us, through Cloud Pub/Sub. nothing in it is believed: it only says which purchase to ask
// Google about. throws when something couldn't be read or saved, so the route answers 500 and it comes again
export async function googleNotice(data: string): Promise<string> {
  let n: Nudge;
  try {
    n = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as Nudge;
  } catch {
    return "ignored";
  }
  if (n.packageName !== PACKAGE()) return "ignored";
  if (n.testNotification) return "test";
  const said = (r: Bought) => (r.ok ? r.state : r.code);
  const one = n.oneTimeProductNotification;
  if (one?.purchaseToken && one.sku) return said(await applyGoogle({ product: one.sku, token: one.purchaseToken }));
  const voided = n.voidedPurchaseNotification;
  if (voided?.orderId) {
    const o = await order(voided.orderId);
    if (o?.state !== "REFUNDED" && o?.state !== "CANCELED") return "ignored";
    return (await refundStore("google", voided.orderId)) ? "refunded" : "already";
  }
  const token = n.subscriptionNotification?.purchaseToken;
  if (!token) return "ignored";
  const s = await readSub(token);
  if (!s) return "unknown";
  const r = await applyPro(token, undefined, s);
  if (!LIVE.includes(s.subscriptionState ?? "")) return "ended"; // the paid-until date already says when Pro ends
  const renews = s.lineItems?.some((l) => l.autoRenewingPlan?.autoRenewEnabled) ?? false;
  const set = await renewalSet(token, renews);
  return set === "will end" ? set : said(r);
}

// an account that's being deleted must never be charged again. Apple leaves that to the person; Google lets us do it.
// throws when Google can't be reached, and then nothing is deleted
export async function cancelGooglePro(userId: string): Promise<number> {
  const { data, error } = await admin().from("store_purchases").select("original_id").eq("user_id", userId).eq("store", "google").eq("kind", "pro").is("refunded_at", null).gt("expires_at", new Date().toISOString()).limit(20);
  // the apps' tables are added by hand (0059): until they are, nobody can have bought anything there
  if (error && !/does not exist|schema cache/i.test(error.message)) throw new Error(`store_purchases: ${error.message}`);
  const tokens = [...new Set((data ?? []).map((r) => r.original_id as string))];
  let n = 0;
  for (const t of tokens) {
    const s = await readSub(t);
    if (!s?.lineItems?.some((l) => l.autoRenewingPlan?.autoRenewEnabled)) continue;
    await google(`purchases/subscriptionsv2/tokens/${encodeURIComponent(t)}:cancel`, { cancellationContext: { cancellationType: "USER_REQUESTED_STOP_RENEWALS" } });
    n++;
  }
  return n;
}
