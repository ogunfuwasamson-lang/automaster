import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { bachs, type CheckoutSession } from "@/lib/bachs";
import { LEGACY_PACK_SIZE, PACK_PRICE, PRO_MONTHLY, pricingFor, type Pricing } from "@/lib/geo-pricing";
import { CREDITS, applicationsFor } from "@/lib/credit-prices";
import { holdForSubmit, holdRequest, lowCreditNotice, settleApplication, settleRequest, walletState } from "@/lib/wallet";
import { alert } from "@/lib/alerts";
import { caught, noteFailure } from "@/lib/caught";
import { planOf } from "@/lib/plans";
import type { RunnerState } from "@/lib/runner-state";
import { submissionAmounts } from "@/lib/fx";

// who pays what, and recording it when they do. everything is paid in credits from the wallet (lib/wallet, prices
// in lib/credit-prices); the agents check paymentNeeded() before pressing submit.


export interface BillingState {
  pricing: Pricing;
  pro: boolean; // a paid-up monthly plan
  planUntil: string | null;
  cancelled: boolean;
  customer: string | null;
  exempt: boolean; // nobody since the wallet (24 nov 2026): admin and team accounts pay credits too
  credits: number; // credits to use now (lib/wallet)
  creditsKnown: boolean; // false when the wallet couldn't be read: never "out of credits", and the pages say so
  held: number; // credits set aside for applications in progress
  expiring: { credits: number; at: string } | null; // the next credits to expire
  bonus: number; // the free submission accounts got from 14 to 24 nov, if unused
  bonusRequests: number; // free funding requests (study group reward, lib/referrals)
}

export async function billingState(userId: string): Promise<BillingState> {
  const db = admin();
  const { data, error } = await db.from("profiles").select("plan, plan_until, plan_cancelled_at, billing_country, bachs_customer, is_admin, submission_credits, bonus_submissions").eq("id", userId).maybeSingle();
  if (error || !data) return { pricing: pricingFor(null), pro: false, planUntil: null, cancelled: false, customer: null, exempt: false, credits: 0, creditsKnown: false, held: 0, expiring: null, bonus: 0, bonusRequests: 0 };
  const wallet = await walletState(userId).catch(async (e) => {
    await noteFailure("wallet", e);
    return null;
  });
  // free funding requests arrive with migration 0033: read on their own, so billing works before it's applied
  const { data: req } = await db.from("profiles").select("bonus_requests").eq("id", userId).maybeSingle();
  return {
    pricing: pricingFor(data.billing_country, await submissionAmounts().catch(() => null)),
    pro: planOf(data.plan, data.plan_until).id === "pro",
    planUntil: data.plan_until,
    cancelled: !!data.plan_cancelled_at,
    customer: data.bachs_customer,
    exempt: false,
    credits: wallet?.balance ?? 0,
    creditsKnown: !!wallet,
    held: wallet?.held ?? 0,
    expiring: wallet?.expiring ?? null,
    bonus: data.bonus_submissions ?? 0,
    bonusRequests: Number((req as { bonus_requests?: number } | null)?.bonus_requests ?? 0),
  };
}

// "pack": buy a pack of submissions (africa). "submission"/"request" are the old one-off payments, still honoured
// for checkouts started before packs.
export type PaymentNeed = { kind: "pack" | "submission" | "pro" | "limit" | "request"; label: string; note: string; resumeAt?: string } | null;

// outgoing emails that ask for money: a credit each (lib/credit-prices). a sponsor's first email counts (its one
// follow-up doesn't), and so does asking a school to waive the deposit (founder, 4 dec 2026)
export const FUNDING_PURPOSES = ["fee_waiver", "aid_reconsideration", "assistantship_inquiry", "scholarship_inquiry", "sponsor_request", "deposit_waiver"];

// may this funding request go out without paying first? a free request (study group, before the wallet) or a credit
export async function requestPaymentNeeded(userId: string, messageId: string): Promise<PaymentNeed> {
  const db = admin();
  const { data: m, error } = await db.from("messages").select("id, purpose, paid_at").eq("id", messageId).eq("user_id", userId).maybeSingle();
  if (error || !m) return null; // before the ops migration: nothing is charged
  if (!FUNDING_PURPOSES.includes(m.purpose as string) || m.paid_at) return null;
  const b = await billingState(userId);
  if (b.exempt || !b.creditsKnown) return null;
  if (b.bonusRequests > 0 || b.credits >= CREDITS.request) return null;
  const { data: held } = await db.from("credit_uses").select("status").eq("user_id", userId).eq("kind", "request").eq("ref", messageId).in("status", ["held", "spent"]).maybeSingle();
  if (held) return null;
  return outOfCredits(b, "to send this request");
}

// what to ask for when the wallet can't cover something
function outOfCredits(b: BillingState, what: string): NonNullable<PaymentNeed> {
  return b.pricing.model === "pack"
    ? { kind: "pack", label: b.pricing.label, note: `you're out of credits. Buy ${b.pricing.label} ${what}` }
    : { kind: "pro", label: b.pricing.label, note: `you're out of credits. Subscribe (${b.pricing.label}) ${what}` };
}

// may this application be submitted without paying first? covered when its credits were set aside, the wallet
// has enough, or the account still has the free submission from before the wallet. nothing is spent here.
export async function paymentNeeded(userId: string, applicationId: string): Promise<PaymentNeed> {
  const db = admin();
  const { data: app, error } = await db.from("applications").select("id, paid_at").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (error || !app || app.paid_at) return null;
  const b = await billingState(userId);
  if (b.exempt || !b.creditsKnown) return null;
  const { data: held } = await db.from("credit_uses").select("status").eq("user_id", userId).eq("kind", "application").eq("ref", applicationId).in("status", ["held", "spent"]).maybeSingle();
  if (held || b.credits >= CREDITS.application || b.bonus > 0) return null;
  return outOfCredits(b, "and the agents submit it straight away");
}

// the submit gate: may the agents press submit on this application now? its credits are set aside here, once per
// application, atomically, so two runners can't both take them. nothing is spent until the school has it
// (chargeSubmitted), so an application that's dropped or never goes in gives them back. returns what's still needed,
// or null.
export async function coverSubmit(userId: string, applicationId: string): Promise<PaymentNeed> {
  const db = admin();
  const { data: app } = await db.from("applications").select("paid_at").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (!app || app.paid_at) return null;
  const r = await holdForSubmit(userId, applicationId);
  // "error": the wallet couldn't be read. that's ours to sort out, not a reason to hold a finished application at the
  // submit button. it goes in, and is charged once it has
  if (r !== "none") return null;
  // the free submission from before the wallet pays when there are no credits
  const { data: got } = await db.rpc("reserve_submission", { uid: userId, app: applicationId });
  if (got === "bonus" || got === "credit" || got === "already") return null;
  return outOfCredits(await billingState(userId), "and the agents submit it straight away");
}

// the school has the application: what was set aside for it is spent, or it's charged now if nothing was. once
export async function chargeSubmitted(userId: string, applicationId: string): Promise<void> {
  const db = admin();
  const { data: app } = await db.from("applications").select("paid_at").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (!app || app.paid_at) return;
  const r = await settleApplication(userId, applicationId);
  if (r === "ok" || r === "already") {
    await db.from("applications").update({ paid_at: new Date().toISOString() }).eq("id", applicationId).is("paid_at", null);
    await lowCreditNotice(userId).catch(caught("payments", undefined));
  } else if (r === "none") await db.rpc("reserve_submission", { uid: userId, app: applicationId });
}

// a funding request is about to be scheduled: a free request (study group, before the wallet) first, then a credit is
// set aside, once per message. it's spent when the email has gone (lib/outbox)
export async function coverRequest(userId: string, messageId: string): Promise<PaymentNeed> {
  const need = await requestPaymentNeeded(userId, messageId);
  const b = await billingState(userId);
  if (b.exempt) return null;
  const db = admin();
  const { data: m } = await db.from("messages").select("purpose, paid_at").eq("id", messageId).eq("user_id", userId).maybeSingle();
  if (!m || !FUNDING_PURPOSES.includes(m.purpose as string) || m.paid_at) return null;
  if (b.bonusRequests > 0) {
    const { data: got } = await db.rpc("reserve_request", { uid: userId, msg: messageId });
    if (got === "bonus" || got === "already") return null;
  }
  // "error" is ours to sort out: the request goes out
  return (await holdRequest(userId, messageId)) === "none" ? (need ?? outOfCredits(b, "to send this request")) : null;
}

// the email has gone: its credit is spent
export async function chargeRequestSent(userId: string, messageId: string): Promise<void> {
  if (await settleRequest(userId, messageId)) await admin().from("messages").update({ paid_at: new Date().toISOString() }).eq("id", messageId).is("paid_at", null);
}

// the monthly product, made in Bachs once
async function proProduct(): Promise<string> {
  if (process.env.BACHS_PRO_PRODUCT) return process.env.BACHS_PRO_PRODUCT;
  const db = admin();
  const { data } = await db.from("billing_settings").select("value").eq("key", "bachs_pro_product").maybeSingle();
  if (data?.value) return data.value;
  const p = await bachs<{ id: string }>("/v1/products", {
    method: "POST",
    body: { name: "Ivyward Pro", description: "160 credits a month for Ivyward's agents: an application uses 10. Cancel any time.", price: { currency: "USD", amount: PRO_MONTHLY.amount }, billing_cycle: { interval: "month", frequency: 1 }, metadata: { plan: "pro" } },
    idempotencyKey: "ivyward-pro-product-v1",
  });
  await db.from("billing_settings").upsert({ key: "bachs_pro_product", value: p.id });
  return p.id;
}

// a Bachs checkout page for one submission or the monthly plan
export async function checkout(userId: string, email: string, kind: "pack" | "submission" | "pro" | "request", returnUrl: string, applicationId?: string, messageId?: string): Promise<string> {
  const b = await billingState(userId);
  // in pack countries every payment is a pack; the application or request it was bought from goes in straight after
  if (b.pricing.model === "pack" && kind !== "pro") kind = "pack";
  if (kind === "pack" && b.pricing.model !== "pack") throw new Error("packs are for applicants in Africa");
  const ref = `ivw_${kind}_${(messageId ?? applicationId ?? userId).slice(0, 8)}_${Date.now().toString(36)}`;
  const metadata = { user_id: userId, kind, ...(applicationId ? { application_id: applicationId } : {}), ...(messageId ? { message_id: messageId } : {}) };
  // the reference goes in the query, before any #section: after the # the browser keeps it and the page never sees it
  const [path, hash] = returnUrl.split("#");
  const success = `${path}${path.includes("?") ? "&" : "?"}paid=${ref}${hash ? `#${hash}` : ""}`;
  const body =
    kind !== "pro"
      ? (() => {
          const currency = b.pricing.model === "pack" ? b.pricing.currency : "USD";
          const amount = b.pricing.model === "pack" ? b.pricing.amount : PACK_PRICE.USD.amount;
          return { pricing: { currency, amount }, billing_currency: currency, customer: { email }, success_url: success, cancel_url: returnUrl, reference: ref, metadata: { ...metadata, credits: String(CREDITS.pack) } };
        })()
      : { product_cart: [{ product_id: await proProduct(), quantity: 1 }], billing_currency: "USD", customer: b.customer ? { customer_id: b.customer } : { email }, success_url: success, cancel_url: returnUrl, reference: ref, metadata };
  const s = await bachs<CheckoutSession>("/v1/checkout-sessions", { method: "POST", body, idempotencyKey: ref });
  // remembered so the return page can confirm the payment directly, without waiting for the webhook
  await admin().from("billing_settings").upsert({ key: `pending:${ref}`, value: s.checkout_id });
  return s.checkout_url;
}

// the applicant came back from checkout: confirm with Bachs and apply it now
export async function confirmReturn(userId: string, ref: string): Promise<{ applied: boolean; kind?: string }> {
  if (!/^ivw_(pack|submission|pro|request)_[\w]+$/.test(ref)) return { applied: false };
  const { data } = await admin().from("billing_settings").select("value").eq("key", `pending:${ref}`).maybeSingle();
  if (!data?.value) return { applied: false };
  const s = await bachs<Checkout>(`/v1/checkout-sessions/${encodeURIComponent(data.value)}`);
  if (s.metadata?.user_id !== userId) return { applied: false };
  return applyPending(ref, { ...s, checkout_id: s.checkout_id ?? data.value });
}

// apply a checkout we were waiting for, and stop waiting once its payment is on record. an underpaid one is kept, so
// the operator can still look it up (paymentAttempts)
async function applyPending(ref: string, c: Checkout): Promise<{ applied: boolean; kind?: string }> {
  const r = await applyCheckout(c);
  if (r.recorded) await admin().from("billing_settings").delete().eq("key", `pending:${ref}`);
  return { applied: r.applied, kind: r.kind };
}

// the worker, once an hour: checkouts opened in the last three days that we never heard back about. someone who paid
// and closed the tab, when the webhook didn't arrive, gets what they bought within the hour
export async function reconcileCheckouts(now = Date.now(), limit = 25): Promise<number> {
  if (!process.env.BACHS_SECRET_KEY) return 0;
  const { data, error } = await admin().from("billing_settings").select("key, value").like("key", "pending:ivw_%").limit(1000);
  if (error) throw new Error(error.message);
  const startedAt = (key: string) => parseInt(key.split("_").pop() ?? "0", 36);
  const recent = (data ?? []).filter((r) => now - startedAt(r.key) < 3 * 86_400_000 && now - startedAt(r.key) > 10 * 60_000).sort((a, b) => startedAt(b.key) - startedAt(a.key));
  let applied = 0;
  for (const r of recent.slice(0, limit)) {
    try {
      const s = await bachs<Checkout>(`/v1/checkout-sessions/${encodeURIComponent(r.value as string)}`);
      if ((await applyPending(r.key.slice(8), { ...s, checkout_id: s.checkout_id ?? (r.value as string) })).applied) applied++;
    } catch (e) {
      await noteFailure("reconcileCheckouts", e);
    }
  }
  return applied;
}

type Checkout = {
  checkout_id?: string;
  status?: string;
  payment_status?: string;
  amount?: string | number;
  currency?: string;
  reference?: string | null;
  metadata?: Record<string, string> | null;
  customer?: { id?: string; customer_id?: string } | string | null;
  subscription?: { id?: string; subscription_id?: string; current_period_end?: string } | string | null;
};

const addMonths = (d: Date, n: number) => {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : null);

// the payment and what it buys, in one database step (supabase/migrations/0054). throws when it couldn't be recorded,
// so the webhook answers 500 and Bachs sends it again: a payment is never dropped quietly
export async function recordPayment(p: { ref: string; userId: string; kind: string; app?: string; msg?: string; amount: number; currency: string | null; raw: unknown; credits?: number; source?: "pack" | "pro"; expires?: Date; proUntil?: Date; customer?: string | null; sub?: string | null }): Promise<"new" | "already" | "healed"> {
  const { data, error } = await admin().rpc("record_payment", {
    ref: p.ref,
    uid: p.userId,
    k: p.kind,
    app: uuid(p.app),
    msg: uuid(p.msg),
    amt: p.amount || null,
    cur: p.currency,
    raw_json: p.raw,
    credits: p.credits ?? 0,
    src: p.source ?? null,
    expires: p.expires?.toISOString() ?? null,
    pro_until: p.proUntil?.toISOString() ?? null,
    customer: p.customer ?? null,
    sub: p.sub ?? null,
  });
  if (error) throw new Error(`payment ${p.ref} wasn't recorded: ${error.message}`);
  return data as "new" | "already" | "healed";
}

// a completed checkout: a pack, the monthly plan, or an old one-off. safe to apply twice.
// applied: this call did it. recorded: the payment is on record (now or before), so nobody needs to try again
export async function applyCheckout(c: Checkout): Promise<{ applied: boolean; recorded: boolean; kind?: string }> {
  const no = { applied: false, recorded: false };
  if (c.status !== "completed" && c.payment_status !== "paid") return no;
  const meta = c.metadata ?? {};
  const userId = meta.user_id;
  if (!userId || !["pack", "submission", "pro", "request"].includes(meta.kind ?? "")) return no;
  const kind = meta.kind as "pack" | "submission" | "pro" | "request";
  const reference = c.checkout_id ?? c.reference ?? "";
  if (!reference) return no;
  // the amount must be a real price, so an edited checkout can't buy a submission for less
  const amt = Number(c.amount ?? 0);
  const amounts = await submissionAmounts().catch(() => ({}) as Record<string, string>);
  // a pack must be paid at (close to) the pack price; the old one-off submissions at a fifth of it (packs were 5)
  const packFloor = c.currency ? Number(amounts[c.currency] ?? PACK_PRICE[c.currency]?.amount ?? 0) * 0.9 : 0; // 10% slack for a refresh mid-checkout
  const floor = kind === "pack" ? packFloor : packFloor / LEGACY_PACK_SIZE;
  if (kind !== "pro" && (!c.currency || amt + 0.001 < floor)) {
    // money arrived and bought nothing: a person decides (credit it or refund it), and the payer is told we have it
    await alert(`billing:underpaid:${reference}`, "A payment came in below the price: no credits were added", { user: userId, kind, paid: `${amt} ${c.currency ?? "(no currency)"}`, expected_at_least: `${floor.toFixed(2)} ${c.currency ?? ""}`, reference, next: "Look it up in Bachs, then add the credits from the account's page in admin, or refund it" });
    await notify({ userId, key: `payment:${reference}`, kind: "info", title: "We have your payment and are checking it", body: "The amount didn't match the price, so your credits aren't in yet. We've been told and will either add them or refund you. You don't need to pay again.", href: "/credits", actionLabel: "See your credits", email: true }).catch((e) => noteFailure("payments", e));
    return { ...no, kind };
  }
  const customer = typeof c.customer === "string" ? c.customer : (c.customer?.id ?? c.customer?.customer_id ?? null);
  const sub = typeof c.subscription === "string" ? c.subscription : (c.subscription?.id ?? c.subscription?.subscription_id ?? null);
  const month = c.subscription && typeof c.subscription === "object" && c.subscription.current_period_end ? new Date(c.subscription.current_period_end) : addMonths(new Date(), 1);
  const proUntil = new Date(month.getTime() + 3 * 86_400_000);
  const state = await recordPayment({
    ref: reference,
    userId,
    kind,
    app: meta.application_id,
    msg: meta.message_id,
    amount: amt,
    currency: c.currency ?? null,
    raw: c,
    customer,
    // a pack's credits last PACK_DAYS from payment (lib/credit-prices); Pro's last the paid month
    ...(kind === "pack" ? { credits: CREDITS.pack, source: "pack" as const, expires: new Date(Date.now() + CREDITS.packDays * 86_400_000) } : {}),
    ...(kind === "pro" ? { credits: CREDITS.pro, source: "pro" as const, expires: proUntil, proUntil, sub } : {}),
  });
  if (state === "already") return { applied: false, recorded: true, kind };

  await afterPayment({ userId, kind, amount: amt, currency: c.currency ?? null, applicationId: meta.application_id, messageId: meta.message_id, healed: state === "healed" });
  return { applied: true, recorded: true, kind };
}

// the money and the credits are in. everything here tidies up and gets the work moving: a step that fails is
// counted and reported (lib/caught), and never undoes or hides the payment. the same after Bachs and after the App Store
export async function afterPayment(p: { userId: string; kind: "pack" | "submission" | "pro" | "request"; amount: number; currency: string | null; applicationId?: string; messageId?: string; healed?: boolean }): Promise<void> {
  const { userId, kind } = p;
  const step = async (f: () => Promise<unknown>) => {
    await f().catch((e) => noteFailure("payments", e));
  };
  // a paying account: anything held for credit goes now, and the reminders to pay stop
  await step(async () => (await import("@/lib/credit")).releaseHeld(userId));
  // they've paid: the reminders to pay, "buy a pack" and "get your first application done" cards are done with
  for (const key of [/^paynudge:/, "pack:offer", "pack:empty", "credits:low"]) await step(() => resolve(userId, key));
  await step(async () => {
    const { data: w } = kind === "pack" || kind === "pro" ? await admin().rpc("credit_balance", { uid: userId }) : { data: null };
    const action = { pack: "billing.pack_paid", request: "billing.request_paid", submission: "billing.submission_paid", pro: "billing.pro_started" }[kind];
    await logEvent({ userId, actor: "user", action, applicationId: kind === "request" ? undefined : (uuid(p.applicationId) ?? undefined), context: { amount: p.amount, currency: p.currency, ...(kind === "pack" ? { credits: CREDITS.pack, balance: Number(w ?? 0) } : {}), ...(kind === "pro" ? { credits: CREDITS.pro } : {}), ...(p.messageId ? { messageId: p.messageId } : {}), ...(p.healed ? { healed: true } : {}) } });
  });
  // the free tier: paying unlocks the agents (lib/free-tier). after the credits land, so the tier reads as paid
  await step(async () => (await import("@/lib/free-tier")).unlockAgents(userId, "paid"));
  // whatever was waiting on payment goes now: the one it was bought from first, then the rest
  if (p.messageId && (kind === "pack" || kind === "request")) {
    await step(() => resolve(userId, `payreq:${p.messageId}`));
    // they paid from the send button: send it now (with the usual undo window)
    await step(async () => (await import("@/lib/outbox")).schedule(userId, p.messageId!, "user"));
  }
  const db = admin();
  const waiting = async (): Promise<string[]> => {
    if (kind === "pack") {
      const { data } = await db.from("applications").select("id").eq("user_id", userId).eq("status", "packet_approved").is("paid_at", null).eq("runner_status", "needs_you");
      return [...new Set([p.applicationId, ...(data ?? []).map((a) => a.id as string)].filter(Boolean))].slice(0, applicationsFor(CREDITS.pack)) as string[];
    }
    if (kind === "pro") {
      const { data } = await db.from("applications").select("id").eq("user_id", userId).eq("runner_status", "needs_you").ilike("runner_note", "%subscribe%");
      return (data ?? []).map((a) => a.id as string);
    }
    return kind === "submission" && p.applicationId ? [p.applicationId] : [];
  };
  await step(async () => {
    for (const id of await waiting()) await step(() => resumeAfterPayment(userId, id));
  });
  if (kind === "pro") await step(async () => void (await db.from("jobs").update({ run_at: new Date().toISOString() }).eq("user_id", userId).eq("status", "queued").or('last_error.like."budget:%",last_error.like."hold:%"')));
}

// a monthly renewal: push the paid-up date forward
export async function applyInvoice(inv: { id?: string; subscription?: string | { id?: string } | null; customer?: string | { id?: string } | null; amount_paid?: string | number; period_end?: string; lines?: unknown }) {
  const sub = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id;
  if (!sub || !inv.id) return { applied: false };
  const { data: prof, error } = await admin().from("profiles").select("id, plan_until").eq("bachs_subscription", sub).maybeSingle();
  if (error) throw new Error(`renewal ${inv.id}: couldn't look up the account: ${error.message}`);
  if (!prof) return { applied: false };
  const from = prof.plan_until && Date.parse(prof.plan_until) > Date.now() ? new Date(prof.plan_until) : new Date();
  const until = inv.period_end ? new Date(Date.parse(inv.period_end) + 3 * 86_400_000) : addMonths(from, 1);
  // the first month's invoice arrives beside the checkout that already gave its credits: on record, but not credited twice
  const { data: justPaid, error: e2 } = await admin().from("billing_events").select("reference").eq("user_id", prof.id).eq("kind", "pro").gte("created_at", new Date(Date.now() - 3 * 86_400_000).toISOString()).limit(1);
  if (e2) throw new Error(`renewal ${inv.id}: couldn't check the first payment: ${e2.message}`);
  const first = !!justPaid?.length;
  // the new month and its credits, lasting until it ends
  const state = await recordPayment({ ref: inv.id, userId: prof.id, kind: "renewal", amount: Number(inv.amount_paid ?? 0), currency: "USD", raw: inv, ...(first ? {} : { credits: CREDITS.pro, source: "pro" as const, expires: until }), proUntil: until });
  return { applied: state !== "already" };
}

export async function subscriptionEnded(s: { id?: string; status?: string; cancel_at_period_end?: boolean }) {
  if (!s.id) return;
  if (s.status === "canceled" || s.cancel_at_period_end) await admin().from("profiles").update({ plan_cancelled_at: new Date().toISOString() }).eq("bachs_subscription", s.id).is("plan_cancelled_at", null);
}

// stop renewing; the plan runs to the end of the month already paid for
export async function cancelPro(userId: string) {
  const { data } = await admin().from("profiles").select("bachs_subscription").eq("id", userId).maybeSingle();
  if (!data?.bachs_subscription) throw new Error("no subscription to cancel");
  await bachs(`/v1/subscriptions/${data.bachs_subscription}`, { method: "DELETE", body: { cancel_at_period_end: true, reason: "Customer requested" } });
  await admin().from("profiles").update({ plan_cancelled_at: new Date().toISOString() }).eq("id", userId);
  await logEvent({ userId, actor: "user", action: "billing.cancelled" });
}

// the account is being deleted: nothing may be charged after it's gone. returns when no subscription can renew, throws when
// Bachs couldn't be asked, so the account isn't deleted while it can still be charged
export async function endSubscription(userId: string): Promise<void> {
  const { data, error } = await admin().from("profiles").select("bachs_subscription, plan_cancelled_at").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.bachs_subscription || data.plan_cancelled_at) return;
  try {
    await cancelPro(userId);
  } catch (e) {
    // already over on their side
    const s = await bachs<{ status?: string; cancel_at_period_end?: boolean }>(`/v1/subscriptions/${data.bachs_subscription}`).catch(() => null);
    if (s && (/^cancel|^expired|^ended|^incomplete_expired/i.test(s.status ?? "") || s.cancel_at_period_end)) return;
    throw e;
  }
}

export async function portalUrl(userId: string): Promise<string | null> {
  const { data } = await admin().from("profiles").select("bachs_customer").eq("id", userId).maybeSingle();
  if (!data?.bachs_customer) return null;
  return (await bachs<{ url: string }>(`/v1/customers/${data.bachs_customer}/portal-sessions`, { method: "POST" })).url;
}

// the agents were stopped at the submit button waiting for payment: start them again
async function resumeAfterPayment(userId: string, applicationId: string) {
  const db = admin();
  const { data: app } = await db.from("applications").select("status, runner_status, runner_mode, runner_state").eq("id", applicationId).maybeSingle();
  await resolve(userId, `pay:${applicationId}`);
  if (!app || app.status !== "packet_approved") return;
  if (!["needs_you", "failed", "idle"].includes(app.runner_status as string) && app.runner_status) return;
  // a fresh go after paying: the stop counters from before (two "stuck" stops on one page end a run before it starts)
  // are cleared. everything paused from the dashboard: it says it waits for that, not "submitting now"
  const { data: cords } = await db.from("ripcords").select("scope_kind").eq("user_id", userId).eq("active", true);
  const held = (cords ?? []).some((c) => c.scope_kind === "all" || c.scope_kind === "agent");
  await db
    .from("applications")
    .update({ runner_status: "ready", runner_note: held ? "paid: it submits when you resume the agents on your dashboard" : "paid: submitting now", runner_state: { ...((app.runner_state as object) ?? {}), samePageCount: 0, rechecks: 0, reason: null, stuckRepeats: 0, stopFingerprint: null, hangs: 0 }, runner_updated_at: new Date().toISOString() })
    .eq("id", applicationId);
  if (app.runner_mode === "phone") {
    const { waitForPhone } = await import("@/lib/phone");
    return waitForPhone(userId, applicationId, { ...((app.runner_state ?? {}) as RunnerState), samePageCount: 0 }, "paid: ready to submit in the app on your phone");
  }
  if (app.runner_mode !== "extension") await enqueue({ userId, agent: "runner", task: "run", payload: { applicationId } });
}

// tell the applicant once that an application is ready and waiting on payment
export async function askToPay(userId: string, applicationId: string, need: NonNullable<PaymentNeed>, school: string) {
  await notify({
    userId,
    key: `pay:${applicationId}`,
    kind: "setup",
    urgent: true,
    title: `${school} is ready to submit`,
    body:
      need.kind === "pack"
        ? `The agents filled every page. Submitting uses ${CREDITS.application} credits and yours are used: buy ${need.label} and they submit it straight away.`
        : need.kind === "submission"
          ? `The agents filled every page. Pay ${need.label} and they submit it straight away.`
          : `The agents filled every page. Submitting uses ${CREDITS.application} credits and yours are used: ${need.label} gives you ${CREDITS.pro} a month.`,
    href: `/applications/${applicationId}?pay=1`,
    actionLabel: need.kind === "pack" ? "Buy a pack" : need.kind === "submission" ? `Pay ${need.label}` : "Subscribe",
    email: true,
  });
}

// staff: what Bachs says about an account's checkouts that never completed (opened, abandoned, declined and why).
// the pending:<ref> rows are kept until a checkout completes, so they are exactly the attempts worth looking at.
export async function paymentAttempts(userId: string): Promise<{ mode: "live" | "sandbox" | "off"; attempts: { ref: string; kind: string; at: string | null; status: string; payment: string; amount: string; detail: string[] }[] }> {
  const key = process.env.BACHS_SECRET_KEY ?? "";
  const mode = !key ? "off" : key.startsWith("sk_live_") ? "live" : "sandbox";
  if (mode === "off") return { mode, attempts: [] };
  const { data } = await admin().from("billing_settings").select("key, value").like("key", "pending:ivw_%").limit(500);
  // the ref ends in base-36 milliseconds: newest first, at most 12 lookups
  const rows = (data ?? []).map((r) => ({ ref: r.key.slice(8), id: r.value as string, ms: parseInt(r.key.split("_").pop() ?? "0", 36) })).sort((a, b) => b.ms - a.ms).slice(0, 60);
  const out: { ref: string; kind: string; at: string | null; status: string; payment: string; amount: string; detail: string[] }[] = [];
  for (const r of rows) {
    if (out.length >= 12) break;
    const s = await bachs<Record<string, unknown>>(`/v1/checkout-sessions/${encodeURIComponent(r.id)}`).catch((e: Error) => ({ status: "lookup failed", error: e.message }) as Record<string, unknown>);
    const meta = (s.metadata ?? {}) as Record<string, string>;
    if (meta.user_id && meta.user_id !== userId) continue;
    if (!meta.user_id && !r.ref.includes(userId.slice(0, 8))) continue;
    // anything in the session that explains a failure, one level deep
    const detail: string[] = [];
    const look = (o: Record<string, unknown>, path: string) => {
      for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === "object" && !Array.isArray(v) && path === "") look(v as Record<string, unknown>, k + ".");
        else if (/fail|error|declin|reason|message|method|channel|card_country|issuer|brand/i.test(k) && v != null && typeof v !== "object") detail.push(`${path}${k}: ${String(v).slice(0, 160)}`);
      }
    };
    look(s, "");
    out.push({ ref: r.ref, kind: r.ref.split("_")[1], at: r.ms ? new Date(r.ms).toISOString() : null, status: String(s.status ?? "?"), payment: String(s.payment_status ?? "?"), amount: `${s.amount ?? ""} ${s.currency ?? ""}`.trim(), detail });
  }
  return { mode, attempts: out };
}
