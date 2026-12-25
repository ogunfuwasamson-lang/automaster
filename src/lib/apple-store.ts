import "server-only";
import { BUNDLE, openStoreNote } from "@/lib/apple-keys";
import { keepPurchase, ownerOf, refundStore, renewalSet, type Bought } from "@/lib/store-purchases";

// credits and Pro bought in the iPhone app. the app shows Apple's own price and buys with StoreKit; Apple signs what was
// bought, and that signed note comes here twice: from the app at once, and from Apple's server soon after (which also
// brings renewals and refunds). whichever comes first counts, once. what it's worth: lib/store-purchases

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
export function productKind(productId: string): "pack" | "pro" | null {
  const p = productId.startsWith(`${BUNDLE()}.`) ? productId.slice(BUNDLE().length + 1) : "";
  return p === PRODUCTS.credits ? "pack" : p === PRODUCTS.pro ? "pro" : null;
}

// the signed note is already checked. by: who is signed in to the app; absent when Apple's server tells us
export async function applyPurchase(t: Transaction, by?: string): Promise<Bought> {
  const kind = productKind(t.productId);
  if (t.bundleId !== BUNDLE() || !kind) return { ok: false, error: "That purchase isn't one of Ivyward's.", code: "unknown" };
  const p = { user: t.appAccountToken ?? null, original: t.originalTransactionId };
  if (t.revocationDate) {
    const owner = await ownerOf(p, by);
    if (by && owner !== by) return { ok: false, error: "That was bought with another Ivyward account. Sign in to it to use the credits.", code: "other_account" };
    await refundStore("apple", t.transactionId);
    return { ok: false, error: "Apple refunded that purchase.", code: "refunded" };
  }
  return keepPurchase(
    {
      ...p,
      store: "apple",
      id: t.transactionId,
      product: t.productId,
      kind,
      renewal: t.transactionId !== t.originalTransactionId,
      environment: t.environment,
      test: t.environment !== "Production",
      amount: (t.price ?? 0) / 1000,
      currency: t.currency ?? null,
      at: t.purchaseDate,
      expires: t.expiresDate ?? null,
      raw: { store: "apple", transaction: t },
    },
    by,
  );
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
      return (await refundStore("apple", t.transactionId)) ? "refunded" : "already";
    case "DID_CHANGE_RENEWAL_STATUS":
      return renewalSet(t.originalTransactionId, n.subtype !== "AUTO_RENEW_DISABLED"); // in their iPhone's settings
    default:
      return "ignored"; // expired, billing retry, price changes: the paid-until date already says when Pro ends
  }
}
