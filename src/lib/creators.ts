import "server-only";
import { randomBytes } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { alert } from "@/lib/alerts";
import { notify } from "@/lib/notify";
import { decrypt, encrypt } from "@/lib/crypto";
import { SITE } from "@/lib/site";
import { CODE, CREATOR_TERMS_VERSION, TERMS, cleanCode, dayKey, monthKey, usd } from "@/lib/creator-terms";
import { describe } from "@/lib/payout-methods";


// the creator partnership (lib/creator-terms has the rules; supabase/migrations/0035 the tables). a creator applies,
// the operator approves them, and from then on visits through their links are counted, accounts made through them
// are linked to them at first sign-in (lib/auth-landing), and those accounts qualify once they've uploaded a CV and
// finished the basic profile (setup and CV uploads call qualifyAccount; the dashboard sweeps too).
// pay is the creator pilot's (lib/creator-terms; supabase/migrations 0048 to 0050): creator_qualify_v2 prices each
// onboarded student in dollars and holds it for 14 days, and the worker's hourly creatorPilot task
// (creator_pilot_tick) adds the first-pack awards, the bonus and releases what has cleared its hold.

export type Creator = {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  handles: Record<string, string>;
  audience: string | null;
  followers: string | null;
  status: "pending" | "active" | "paused" | "rejected";
  rate_ngn: number;
  note: string | null;
  created_at: string;
  approved_at: string | null;
};
export type Link = { id: string; code: string; label: string | null; created_at: string };
export type LinkStats = { link_id: string; visits: number; visits_since: number; signups: number; qualified: number; qualified_since: number };
export type Post = { id: string; url: string; platform: string; title: string | null; posted_on: string; status: "submitted" | "approved" | "rejected"; note: string | null; created_at: string };
export type Withdrawal = { id: string; amount_ngn: number; amount_usd: number | null; currency: string | null; amount_local: number | null; status: "pending" | "paid" | "rejected"; reference: string | null; note: string | null; requested_at: string; processed_at: string | null; bank: { currency?: string; method?: string; account_name?: string; label?: string } };
export type Bank = { currency: string; method: string; account_name: string; label: string; updated_at: string };
export type Referral = {
  id: string;
  created_at: string;
  status: "pending" | "qualified" | "duplicate" | "rejected";
  reason: string | null;
  qualified_at: string | null;
  earn_usd: number;
  release_at: string | null;
  pack_usd: number;
  pack_status: "none" | "held" | "released" | "refunded" | "void";
  pack_release_at: string | null;
  link_id: string | null; has_cv: boolean; has_profile: boolean; initial: string };

export const VISITOR_COOKIE = "iv_vid";
export const CREATOR_COOKIE = "iv_creator";
export const linkUrl = (code: string) => `${SITE.url}/c/${code}`;

const COLS = "id, user_id, name, phone, handles, audience, followers, status, rate_ngn, note, created_at, approved_at";

export async function creatorFor(userId: string): Promise<Creator | null> {
  const { data } = await admin().from("creators").select(COLS).eq("user_id", userId).maybeSingle();
  return (data as Creator | null) ?? null;
}

// whether the creator tables are there yet (supabase/migrations/0035): until they are, the studio says it opens soon
export async function creatorsReady(): Promise<boolean> {
  const { error } = await admin().from("creators").select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}

export async function creatorById(id: string): Promise<Creator | null> {
  const { data } = await admin().from("creators").select(COLS).eq("id", id).maybeSingle();
  return (data as Creator | null) ?? null;
}

// ---- applying ----

export type Application = { name: string; phone: string; handles: Record<string, string>; audience: string; followers: string };

export async function applyAsCreator(userId: string, email: string, a: Application): Promise<Creator> {
  const db = admin();
  const { data, error } = await db
    .from("creators")
    .insert({ user_id: userId, name: a.name, phone: a.phone, handles: a.handles, audience: a.audience, followers: a.followers, rate_ngn: 0 /* the old naira rate; the pilot prices in dollars (creator_pay_settings) */, terms_accepted_at: new Date().toISOString() })
    .select(COLS)
    .single();
  if (error) throw new Error(/duplicate/.test(error.message) ? "You've already applied." : error.message);
  await logEvent({ userId, actor: "user", action: "creator.applied", context: { handles: a.handles, terms: CREATOR_TERMS_VERSION } }).catch(() => {});
  await alert(`creator-applied:${userId}`, `New creator application: ${a.name}`, { email, handles: a.handles, followers: a.followers, audience: a.audience, review: "tryivyward.com/admin?view=creators" });
  return data as Creator;
}

// ---- links ----

export async function linksOf(creatorId: string): Promise<Link[]> {
  const { data } = await admin().from("creator_links").select("id, code, label, created_at").eq("creator_id", creatorId).order("created_at", { ascending: true });
  return (data ?? []) as Link[];
}

const suffix = () => randomBytes(3).toString("hex").slice(0, 4);

// a new link: the code they asked for, or one made from their name and the label. returns the link or what's wrong.
export async function createLink(c: Creator, label: string | null, wanted: string | null): Promise<Link | { error: string }> {
  const db = admin();
  const { count } = await db.from("creator_links").select("id", { count: "exact", head: true }).eq("creator_id", c.id);
  if ((count ?? 0) >= TERMS.maxLinks) return { error: `You can have up to ${TERMS.maxLinks} links.` };
  const first = cleanCode(c.name.split(/\s+/)[0] ?? "") || "ivy";
  const tries = wanted ? [cleanCode(wanted)] : [cleanCode(`${first}-${label ?? ""}`), `${first}-${suffix()}`, `${first}-${suffix()}`, `${first}-${suffix()}`];
  for (const code of tries) {
    if (!CODE.test(code)) {
      if (wanted) return { error: "Use 3 to 24 letters, numbers or hyphens." };
      continue;
    }
    const { data, error } = await db.from("creator_links").insert({ creator_id: c.id, code, label }).select("id, code, label, created_at").single();
    if (!error) {
      await logEvent({ userId: c.user_id, actor: "user", action: "creator.link_created", context: { code, label } }).catch(() => {});
      return data as Link;
    }
    if (!/duplicate|unique/i.test(error.message)) return { error: "Couldn't make the link. Try again." };
    if (wanted) return { error: `${code} is taken. Try another.` };
  }
  return { error: "Couldn't make the link. Try again." };
}

export async function renameLink(creatorId: string, linkId: string, label: string | null) {
  await admin().from("creator_links").update({ label }).eq("id", linkId).eq("creator_id", creatorId);
}

// a visit through a link: counted once per visitor per day, only while the creator is active
export async function recordVisit(code: string, visitor: string, viewerId: string | null): Promise<boolean> {
  const db = admin();
  const { data: link } = await db.from("creator_links").select("id, creators!inner(user_id, status)").eq("code", code).maybeSingle();
  if (!link) return false;
  const c = link.creators as unknown as { user_id: string; status: string };
  if (c.status !== "active" || c.user_id === viewerId) return true;
  await db.from("creator_clicks").upsert({ link_id: link.id, visitor, day: dayKey(new Date()) }, { onConflict: "link_id,visitor,day", ignoreDuplicates: true });
  return true;
}

// first sign-in through a creator's link: the new account is theirs. only fresh accounts, never the creator's own,
// and a second account from the same device is marked a duplicate (it doesn't count).
export async function attributeSignup(userId: string, createdAt: string | undefined, code: string | undefined, visitor: string | undefined) {
  if (!code || !CODE.test(code)) return;
  if (!createdAt || Date.now() - new Date(createdAt).getTime() > 3 * 86400_000) return;
  const db = admin();
  const { data: link } = await db.from("creator_links").select("id, creator_id, creators!inner(user_id, status)").eq("code", code).maybeSingle();
  if (!link) return;
  const c = link.creators as unknown as { user_id: string; status: string };
  if (c.status !== "active" || c.user_id === userId) return;
  let status: "pending" | "duplicate" = "pending";
  let reason: string | null = null;
  if (visitor) {
    const { count } = await db.from("creator_referrals").select("id", { count: "exact", head: true }).eq("creator_id", link.creator_id).eq("visitor", visitor).neq("user_id", userId);
    if (count) {
      status = "duplicate";
      reason = "Same device as an earlier sign-up";
    }
  }
  const { error } = await db.from("creator_referrals").insert({ user_id: userId, creator_id: link.creator_id, link_id: link.id, visitor: visitor ?? null, status, reason });
  if (error) return; // already linked to a creator
  await logEvent({ userId, actor: "system", action: "creator.signup", context: { creator: link.creator_id, code, status } }).catch(() => {});
  if (status === "pending") await qualifyAccount(userId);
}

// an account made through a creator's link may qualify now (it just uploaded a CV or finished setup)
export async function qualifyAccount(userId: string): Promise<boolean> {
  const { data } = await admin().rpc("creator_qualify_v2", { cid: null, uid: userId });
  const n = Number(data ?? 0);
  if (n) await logEvent({ userId, actor: "system", action: "creator.qualified", context: {} }).catch(() => {});
  return n > 0;
}

export async function sweepCreator(creatorId: string): Promise<number> {
  const { data } = await admin().rpc("creator_qualify_v2", { cid: creatorId, uid: null });
  return Number(data ?? 0);
}

// ---- the dashboard ----

export type Funnel = { visits: number; signups: number; with_cv: number; with_profile: number; qualified: number; duplicates: number };
export type Day = { day: string; visits: number; signups: number; qualified: number };

// what a creator has earned, in dollars: held is still inside its 14-day hold, released has cleared it. paid and
// pending are payouts already sent or waiting; available is what they can ask for now.
export type Money = { onboarded: number; packs: number; held: number; released: number; earned: number; paid: number; pending: number; available: number };

export async function moneyOf(creatorId: string): Promise<Money> {
  const db = admin();
  const [{ data: rows }, { data: ws }] = await Promise.all([
    db.rpc("creator_balance_usd", { cid: creatorId }),
    db.from("creator_withdrawals").select("amount_usd, status").eq("creator_id", creatorId).in("status", ["pending", "paid"]),
  ]);
  const b = ((rows ?? []) as { onboarded: number; packs: number; held_usd: number; released_usd: number; payable_usd: number }[])[0];
  const sum = (status: string) => (ws ?? []).filter((w) => w.status === status).reduce((a, w) => a + Number(w.amount_usd ?? 0), 0);
  const held = Number(b?.held_usd ?? 0);
  const released = Number(b?.released_usd ?? 0);
  return {
    onboarded: Number(b?.onboarded ?? 0),
    packs: Number(b?.packs ?? 0),
    held,
    released,
    earned: Math.round((held + released) * 100) / 100,
    paid: sum("paid"),
    pending: sum("pending"),
    available: Number(b?.payable_usd ?? 0),
  };
}

export async function overviewOf(c: Creator, now = new Date()) {
  const db = admin();
  await sweepCreator(c.id).catch(() => 0);
  const month = monthKey(now);
  const since = `${month}-01`;
  const from30 = dayKey(new Date(now.getTime() - 29 * 86400_000));
  const [links, { data: ls }, { data: f }, { data: days }, money, { data: posts }] = await Promise.all([
    linksOf(c.id),
    db.rpc("creator_link_stats", { cid: c.id, since }),
    db.rpc("creator_funnel_v2", { cid: c.id, since }),
    db.rpc("creator_daily", { cid: c.id, since: from30 }),
    moneyOf(c.id),
    db.from("creator_posts").select("id, url, platform, title, posted_on, status, note, created_at").eq("creator_id", c.id).gte("posted_on", since).order("posted_on", { ascending: false }),
  ]);
  const stats = new Map(((ls ?? []) as LinkStats[]).map((s) => [s.link_id, s]));
  const fr = ((f ?? []) as Omit<Funnel, "visits">[])[0] ?? { signups: 0, with_cv: 0, with_profile: 0, qualified: 0, duplicates: 0 };
  const visits = [...stats.values()].reduce((a, s) => a + Number(s.visits_since), 0);
  return {
    month,
    links: links.map((l) => ({ ...l, url: linkUrl(l.code), stats: stats.get(l.id) ?? { link_id: l.id, visits: 0, visits_since: 0, signups: 0, qualified: 0, qualified_since: 0 } })),
    funnel: { visits, ...fr } as Funnel,
    days: ((days ?? []) as Day[]).map((d) => ({ day: String(d.day), visits: Number(d.visits), signups: Number(d.signups), qualified: Number(d.qualified) })),
    money,
    posts: (posts ?? []) as Post[],
  };
}

export async function referralsOf(creatorId: string, limit = 300): Promise<Referral[]> {
  await sweepCreator(creatorId).catch(() => 0);
  const { data } = await admin().rpc("creator_referral_list_usd", { cid: creatorId, lim: limit, reveal: false });
  return (data ?? []) as Referral[];
}

// ---- content ----

export async function postsOf(creatorId: string): Promise<Post[]> {
  const { data } = await admin().from("creator_posts").select("id, url, platform, title, posted_on, status, note, created_at").eq("creator_id", creatorId).order("posted_on", { ascending: false }).limit(200);
  return (data ?? []) as Post[];
}

export async function addPost(c: Creator, p: { url: string; platform: string; title: string | null; posted_on: string }): Promise<string | null> {
  const { error } = await admin().from("creator_posts").insert({ creator_id: c.id, ...p });
  if (error) return /duplicate|unique/i.test(error.message) ? "You've already added this video." : "Couldn't save it. Try again.";
  await logEvent({ userId: c.user_id, actor: "user", action: "creator.post_added", context: { platform: p.platform, url: p.url } }).catch(() => {});
  return null;
}

// a creator can take back a video the team hasn't reviewed yet
export async function removePost(creatorId: string, postId: string): Promise<boolean> {
  const { data } = await admin().from("creator_posts").delete().eq("id", postId).eq("creator_id", creatorId).eq("status", "submitted").select("id");
  return !!data?.length;
}

// ---- payouts ----

export async function bankOf(creatorId: string): Promise<Bank | null> {
  const { data } = await admin().from("creator_banks").select("currency, method, account_name, label, updated_at").eq("creator_id", creatorId).maybeSingle();
  return (data as Bank | null) ?? null;
}

// where payouts go, in the creator's currency (lib/payout-methods checked it): every detail encrypted together, and
// the label (the bank or network and the last four digits) kept to show back
export async function saveBank(c: Creator, d: { currency: string; method: string; account_name: string; label: string; details: Record<string, string> }) {
  const { error } = await admin()
    .from("creator_banks")
    .upsert({ creator_id: c.id, currency: d.currency, method: d.method, account_name: d.account_name, label: d.label, details_enc: encrypt(JSON.stringify(d.details)), updated_at: new Date().toISOString() });
  if (error) throw new Error("Couldn't save your payout details. Try again.");
  await logEvent({ userId: c.user_id, actor: "user", action: "creator.bank_saved", context: { currency: d.currency, method: d.method, label: d.label } }).catch(() => {});
}

export async function withdrawalsOf(creatorId: string): Promise<Withdrawal[]> {
  const { data } = await admin().from("creator_withdrawals").select("id, amount_ngn, amount_usd, currency, amount_local, status, reference, note, requested_at, processed_at, bank").eq("creator_id", creatorId).order("requested_at", { ascending: false }).limit(100);
  return (data ?? []) as Withdrawal[];
}

export async function requestWithdrawal(c: Creator, email: string, amount: number): Promise<string | null> {
  if (c.status !== "active") return "Payouts are paused on your account. Message the Ivyward team.";
  amount = Math.round(amount * 100) / 100;
  if (!Number.isFinite(amount) || amount < TERMS.minWithdrawal) return `The smallest payout is ${usd(TERMS.minWithdrawal)}.`;
  const db = admin();
  const { data: bank } = await db.from("creator_banks").select("currency, method, account_name, label, details_enc").eq("creator_id", c.id).maybeSingle();
  if (!bank) return "Add your payout details first.";
  const money = await moneyOf(c.id);
  const { data, error } = await db.rpc("creator_request_withdrawal_usd", { cid: c.id, amt: amount, bank });
  if (error) return "Couldn't send the request. Try again.";
  if (data === "pending") return "You already have a payout on its way. You can ask for the next one once it's paid.";
  if (data === "too_little") return `The smallest payout is ${usd(TERMS.minWithdrawal)}.`;
  if (data === "too_much") return money.available > 0 ? `You can withdraw up to ${usd(money.available)} now. Newer earnings unlock ${TERMS.holdDays} days after they're earned.` : `Nothing has cleared the ${TERMS.holdDays}-day hold yet.`;
  if (data !== "ok") return "Payouts are paused on your account. Message the Ivyward team.";
  await logEvent({ userId: c.user_id, actor: "user", action: "creator.withdrawal_requested", context: { amount } }).catch(() => {});
  await alert(`creator-withdrawal:${c.id}:${Date.now()}`, `Creator payout requested: ${usd(amount)} to ${c.name}`, {
    email,
    to: `${bank.label} (${bank.currency}), ${bank.account_name}`,
    due: `within ${TERMS.payoutHours} hours`,
    pay: "tryivyward.com/admin?view=creators",
  });
  return null;
}

// ---- the operator ----

// everything the operator needs to send a payout, decrypted only when they ask: each detail's label and value
export async function payoutDetails(withdrawalId: string): Promise<{ currency: string; rows: [string, string][] } | null> {
  const { data } = await admin().from("creator_withdrawals").select("bank").eq("id", withdrawalId).maybeSingle();
  const b = data?.bank as { currency?: string; method?: string; details_enc?: string } | null;
  if (!b?.details_enc) return null;
  try {
    const details = JSON.parse(decrypt(b.details_enc)) as Record<string, string>;
    return { currency: b.currency ?? "NGN", rows: describe(b.currency ?? "NGN", b.method ?? "bank", details) };
  } catch {
    return null;
  }
}

export async function setCreatorStatus(id: string, status: Creator["status"], note: string | null, by: string) {
  const db = admin();
  const c = await creatorById(id);
  if (!c) throw new Error("No such creator");
  const patch: Record<string, unknown> = { status, note };
  if (status === "active" && !c.approved_at) patch.approved_at = new Date().toISOString();
  await db.from("creators").update(patch).eq("id", id);
  await logEvent({ userId: c.user_id, actor: "user", action: "staff.creator_status", context: { by, from: c.status, to: status, note } }).catch(() => {});
  if (status === "active" && c.status !== "active") {
    await notify({ userId: c.user_id, key: `creator:approved:${id}`, kind: "info", title: "You're in: Ivyward creator partnership", body: `Your creator account is approved. Make your link, post your first video, and earn ${usd(TERMS.onboardUsd)} for every student who signs up and finishes their profile, plus ${usd(TERMS.packUsd)} when they buy their first application pack.`, href: "/creator", actionLabel: "Open your creator dashboard", email: true }).catch(() => {});
  } else if (status === "rejected" && c.status === "pending") {
    await notify({ userId: c.user_id, key: `creator:rejected:${id}`, kind: "info", title: "Your creator application", body: note ? `We can't take your application forward right now: ${note}` : "We can't take your application forward right now. Thank you for applying.", href: "/creator", actionLabel: "See details", email: true }).catch(() => {});
  }
}

export async function settleWithdrawal(id: string, outcome: "paid" | "rejected", text: string | null, by: string): Promise<string | null> {
  const db = admin();
  const { data: w } = await db.from("creator_withdrawals").update({ status: outcome, ...(outcome === "paid" ? { reference: text } : { note: text }), processed_at: new Date().toISOString(), processed_by: by }).eq("id", id).eq("status", "pending").select("creator_id, amount_ngn, amount_usd, currency, amount_local").maybeSingle();
  if (!w) return "Already processed.";
  const c = await creatorById(w.creator_id as string);
  if (!c) return null;
  await logEvent({ userId: c.user_id, actor: "user", action: `staff.creator_withdrawal_${outcome}`, context: { by, amount_usd: w.amount_usd, amount_ngn: w.amount_ngn, text } }).catch(() => {});
  await notify({
    userId: c.user_id,
    key: `creator:payout:${id}`,
    kind: "info",
    title: outcome === "paid" ? `Your ${w.amount_usd != null ? usd(Number(w.amount_usd)) : `₦${Number(w.amount_ngn).toLocaleString("en-NG")}`} payout is on its way` : "Your payout request wasn't paid",
    body: outcome === "paid" ? `We've sent your creator payout${text ? ` (reference ${text})` : ""}. It can take a few minutes to show in your account.` : `${text ? `${text} ` : ""}The amount is back in your balance, so you can request it again.`,
    href: "/creator/payouts",
    actionLabel: "See payouts",
    email: true,
  }).catch(() => {});
  return null;
}

export async function reviewPost(id: string, status: Post["status"], note: string | null) {
  await admin().from("creator_posts").update({ status, note }).eq("id", id);
}

// the operator marks a sign-up as not genuine (or puts it back): its onboarding money, its pack money and its part in the
// milestone stop counting (supabase/migrations/0058), or count again once it qualifies
export async function setReferral(id: string, status: "rejected" | "pending", reason: string | null, by: string) {
  const db = admin();
  const { data: r } = await db.from("creator_referrals").update({ status, reason: status === "rejected" ? reason : null, ...(status === "pending" ? { qualified_at: null, earn_ngn: 0, earn_usd: 0, release_at: null } : {}) }).eq("id", id).select("user_id, creator_id").maybeSingle();
  if (!r) return;
  if (r.user_id) await logEvent({ userId: r.user_id as string, actor: "user", action: `staff.creator_referral_${status}`, context: { by, creator: r.creator_id, reason } }).catch(() => {});
  if (status === "pending") await sweepCreator(r.creator_id as string);
}

// the operator deletes a creator profile: the creator row and everything under it (links, visits, sign-up records,
// videos, payout details and payout history) go for good. their Ivyward account stays, and they could apply again.
// a payout still waiting must be paid or rejected first. what they had is kept in the event log.
export async function deleteCreator(id: string, by: string): Promise<string | null> {
  const db = admin();
  const c = await creatorById(id);
  if (!c) return "Already deleted.";
  const { count: waiting } = await db.from("creator_withdrawals").select("id", { count: "exact", head: true }).eq("creator_id", id).eq("status", "pending");
  if (waiting) return "They have a payout waiting. Pay or reject it first.";
  const [{ data: links }, { data: money }, { count: signups }, { count: qualified }] = await Promise.all([
    db.from("creator_links").select("code").eq("creator_id", id),
    db.from("creator_withdrawals").select("amount_ngn, amount_usd").eq("creator_id", id).eq("status", "paid"),
    db.from("creator_referrals").select("id", { count: "exact", head: true }).eq("creator_id", id),
    db.from("creator_referrals").select("id", { count: "exact", head: true }).eq("creator_id", id).eq("status", "qualified"),
  ]);
  const { error } = await db.from("creators").delete().eq("id", id);
  if (error) return "Couldn't delete it. Try again.";
  await logEvent({
    userId: c.user_id,
    actor: "user",
    action: "staff.creator_deleted",
    context: { by, name: c.name, status: c.status, handles: c.handles, rate: c.rate_ngn, links: (links ?? []).map((l) => l.code), signups: signups ?? 0, qualified: qualified ?? 0, paid_usd: (money ?? []).reduce((a, w) => a + Number(w.amount_usd ?? 0), 0), paid_ngn: (money ?? []).reduce((a, w) => a + Number(w.amount_ngn), 0) },
  }).catch(() => {});
  return null;
}

// a first pack that was refunded: its $2 award comes back off the creator's balance (or never pays, if still held)
export async function markPackRefunded(reference: string, by: string): Promise<number> {
  const { data } = await admin().rpc("creator_pack_refunded", { ref: reference });
  const n = Number(data ?? 0);
  if (n) await logEvent({ userId: by, actor: "user", action: "staff.creator_pack_refunded", context: { by, reference } }).catch(() => {});
  return n;
}
