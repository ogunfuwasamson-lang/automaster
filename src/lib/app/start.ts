import "server-only";
import type { Auth } from "@/lib/app/http";
import { homeView } from "@/lib/app/home";
import { bookOf, daysLeft, firstNameOf, initialsOf, schoolBook, type School } from "@/lib/app/shared";
import { appStores } from "@/lib/app-store";
import { appleReady, keepAppleKey } from "@/lib/apple-account";
import { productIds } from "@/lib/apple-store";
import { attributeSignup } from "@/lib/creators";
import { DOC_KINDS, DOC_KIND_WHY } from "@/lib/doc-kinds";
import { isLocked } from "@/lib/free-tier";
import { YOUNGEST } from "@/lib/form-basics";
import { gcalReady } from "@/lib/gcal";
import { composioMail, gmailConfigured } from "@/lib/gmail";
import { userPlan } from "@/lib/budget";
import { LEVEL_LABEL, loadProfile, REGIONS } from "@/lib/profile";
import { regionName } from "@/lib/app/home";
import { reach } from "@/lib/google-keys";
import { instantMatches } from "@/lib/matches";
import { logEvent } from "@/lib/events";
import { recordSignup } from "@/lib/referrals";
import { CONTACT, SITE } from "@/lib/site";
import { admin } from "@/lib/supabase/admin";
import { whatsappState } from "@/lib/whatsapp-server";

// before the first screen, and the first minutes in the app

// the youngest someone can be to use the apps: 16, or 18 if YOUNGEST_AGE says so. never younger, because below 16 much of
// Europe wants a parent's yes before an account can hold someone's details
const youngest = () => (process.env.YOUNGEST_AGE?.trim() === "18" ? 18 : YOUNGEST);

// what a phone app needs before anyone signs in. public settings only: this answer needs no account
export function configView() {
  return {
    // below this version the app asks to be updated: it can't work with this server any more
    oldest: process.env.APP_OLDEST_VERSION ?? "1.0",
    // where the law has the app stores say how old someone is (Texas, Brazil, California from january 2027), the app opens
    // only for people this old. it asks the store there and nobody anywhere else, and keeps the answer to itself
    youngest: youngest(),
    // where an iPhone goes to update. Google Play finds the app by its id
    appStore: appStores().apple,
    auth: { url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" },
    signIn: { apple: appleReady(), google: !!process.env.APP_GOOGLE_SIGNIN, email: true },
    products: productIds(),
    // how Google reaches an Android phone for alerts. none until Firebase is set up: the app then asks for its alerts itself
    alerts: { android: reach() },
    pages: { privacy: `${SITE.url}/privacy`, terms: `${SITE.url}/terms`, help: `${SITE.url}/guides`, ai: `${SITE.url}/guides/is-it-allowed-to-use-ai-for-university-applications` },
    // where a person answers: "Write to a person" in the app's Help, which both stores want an app to have
    write: CONTACT,
  };
}

// has setup been done? the level, a field or two, and where they want to study
const setUp = (p: ReturnType<typeof loadProfile>) => !!p.goals.study_level && (p.preferences.regions ?? []).length > 0;
// someone with papers or applications is already at work, on the website or by WhatsApp, whatever they skipped on the way:
// the app opens on their work and never asks them to start again (the website's own home page has the same rule)
async function atWork(uid: string): Promise<boolean> {
  const db = admin();
  const [docs, apps] = await Promise.all([
    db.from("documents").select("id", { count: "exact", head: true }).eq("user_id", uid),
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", uid),
  ]);
  return !!docs.count || !!apps.count;
}

// the app calls this once after every sign-in: a new account gets its welcome credits and whoever invited them is
// credited, exactly as when the website signs someone in (lib/auth-landing)
export async function startSession({ user }: Auth, o: { ref?: string; creator?: string; timezone?: string; name?: string; appleCode?: string; platform?: "ios" | "android" }) {
  const db = admin();
  const fresh = !!user.created_at && Date.now() - Date.parse(user.created_at) < 10 * 60_000;
  await recordSignup(user.id, user.created_at, o.ref, { via: o.platform ?? "ios" } as unknown as Parameters<typeof recordSignup>[3]).catch(() => {});
  if (o.creator) await attributeSignup(user.id, user.created_at, o.creator, undefined).catch(() => {});
  if (o.appleCode) await keepAppleKey(user.id, o.appleCode).catch(() => false);
  const { data: prof } = await db.from("profiles").select("profile, portal_details, full_name, timezone, ai_agreed_at").eq("id", user.id).maybeSingle();
  // Apple says someone's name once, the first time they sign in
  const patch: Record<string, unknown> = {};
  if (o.timezone && !prof?.timezone) patch.timezone = o.timezone;
  if (o.name && !prof?.full_name) patch.full_name = o.name;
  if (Object.keys(patch).length) await db.from("profiles").update(patch).eq("id", user.id);
  const p = loadProfile(prof?.profile);
  const name = p.identity.full_name ?? (prof?.full_name as string | null) ?? o.name ?? null;
  const ready = setUp(p) || (await atWork(user.id));
  return { user: { id: user.id, email: user.email ?? null, name, firstName: firstNameOf(prof?.portal_details, name, p.identity.citizenship), initials: initialsOf(name, user.email) }, isNew: fresh && !ready, needsSetup: !ready, agreed: !!prof?.ai_agreed_at };
}

// their yes to AI reading what they add, asked once, before anything is sent to it
export async function agreeToAi({ user }: Auth) {
  const { error } = await admin().from("profiles").update({ ai_agreed_at: new Date().toISOString() }).eq("id", user.id).is("ai_agreed_at", null);
  if (error) throw new Error(error.message);
  await logEvent({ userId: user.id, actor: "user", action: "ai.agreed", context: { via: "ios" } }).catch(() => "");
  return { ok: true };
}

// the terms they can still aim for, soonest first: a fall is out of reach from May of its year, a spring from October
// of the year before. the same three the website offers
export function termsAhead(today: string, n = 3): string[] {
  const y = Number(today.slice(0, 4));
  const all = [0, 1, 2, 3].flatMap((i) => [{ name: `Spring ${y + i}`, last: `${y + i - 1}-10-01` }, { name: `Fall ${y + i}`, last: `${y + i}-05-01` }]);
  return all.filter((t) => today < t.last).slice(0, n).map((t) => t.name);
}
// "fall-2027", as the website keeps it, and "Fall 2027", as people say it
const termName = (t: string | null) => (t ? t.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : null);

export async function onboardingView({ user }: Auth) {
  const uid = user.id;
  const db = admin();
  const [{ data: prof }, { data: docs }, { plan }, { data: mail }, { data: cal }, wa, locked, { count: apps }] = await Promise.all([
    db.from("profiles").select("profile, target_term, portal_details").eq("id", uid).single(),
    db.from("documents").select("id, kind, filename, status").eq("user_id", uid).order("created_at", { ascending: false }).limit(20),
    userPlan(uid),
    db.from("mail_accounts").select("email, status").eq("user_id", uid).maybeSingle(),
    db.from("profiles").select("calendar_account").eq("id", uid).maybeSingle(),
    whatsappState(uid).catch(() => null),
    isLocked(uid).catch(() => false),
    db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", uid),
  ]);
  const p = loadProfile(prof?.profile);
  return {
    done: setUp(p),
    level: p.goals.study_level ?? null,
    levels: Object.entries(LEVEL_LABEL).map(([id, name]) => ({ id, name })),
    fields: p.goals.fields ?? [],
    degrees: p.goals.degree_types ?? [],
    term: termName(p.goals.target_term ?? (prof?.target_term as string | null) ?? null),
    terms: termsAhead(new Date().toISOString().slice(0, 10)),
    passport: p.identity.citizenship ?? ((prof?.portal_details ?? {}) as Record<string, string | undefined>).passport_country ?? null,
    english: p.english.route ?? null,
    regions: p.preferences.regions ?? [],
    allRegions: Object.keys(REGIONS).map((id) => ({ id, name: regionName(id) })),
    mostRegions: plan.maxRegions,
    documents: (docs ?? []).map((d) => ({ id: d.id as string, kind: d.kind as string, name: d.filename as string, state: d.status === "extracted" ? "read" : d.status === "failed" ? "failed" : "reading" })),
    kinds: DOC_KINDS.map(([id, label]) => ({ id, label, why: DOC_KIND_WHY[id] ?? null })),
    gmail: { available: gmailConfigured(), email: mail?.status === "active" ? (mail.email as string) : null, via: composioMail() ? ("composio" as const) : ("google" as const) }, // whose name Google shows
    calendar: { available: gcalReady(), on: !!cal?.calendar_account },
    whatsapp: wa ? { state: wa.status, phone: wa.phone ?? null } : null,
    locked,
    matches: apps ?? 0,
  };
}

// the first matches, a minute into setup: programmes the agents have already checked that fit what's been said so far.
// what's on each card is only what the school's own pages said (lib/match-rules)
export type FirstMatch = {
  id: string; // the programme
  school: School;
  programme: string;
  degree: string | null;
  deadline: { date: string | null; days: number | null };
  tuition: number | null; // US dollars a year
  points: { good: boolean; text: string }[];
};
export async function firstMatchesView({ user, sb }: Auth): Promise<{ items: FirstMatch[] }> {
  const found = await instantMatches(user.id, 6);
  if (!found.length) return { items: [] };
  const { data } = await admin().from("programs").select("id, schools(id, name, city, country)").in("id", found.map((m) => m.programId));
  const schools = new Map(((data ?? []) as unknown as { id: string; schools: { id: string; name: string; city: string | null; country: string | null } | null }[]).flatMap((p) => (p.schools ? [[p.id, p.schools] as const] : [])));
  const { count } = await sb.from("applications").select("id", { count: "exact", head: true });
  const book = count ? await schoolBook(sb) : bookOf(found.flatMap((m, i) => { const s = schools.get(m.programId); return s ? [{ id: s.id, name: s.name, at: String(i) }] : []; }));
  return {
    items: found.flatMap((m) => {
      const s = schools.get(m.programId);
      if (!s) return [];
      const points = [
        m.tuition === 0 ? { good: true, text: "No tuition to pay" } : null,
        m.funding === "fully funded option" ? { good: true, text: "Funding can cover all of it" } : m.funding ? { good: true, text: "Full funding is possible" } : null,
        m.englishWaiver ? { good: true, text: "A letter works in place of an English test" } : null,
        m.awards ? { good: true, text: m.awards === 1 ? "One scholarship to go for" : `${m.awards} scholarships to go for` } : null,
        m.deadline ? null : { good: false, text: "The next closing date isn't out yet" },
        m.rankingNote ? { good: true, text: m.rankingNote.slice(0, 90) } : null,
      ].filter((x) => x !== null);
      return [{ id: m.programId, school: book.of(s), programme: m.program, degree: m.degree || null, deadline: { date: m.deadline?.date ?? null, days: daysLeft(m.deadline?.date) }, tuition: m.tuition, points: points.slice(0, 3) }];
    }),
  };
}
// the ones they swiped away: kept as dropped, so no agent suggests them again. anything already being worked on stays
export async function passFirst({ user }: Auth, { pass }: { pass: string[] }) {
  const db = admin();
  for (const program_id of pass) {
    const { data: had } = await db.from("applications").select("id, status").eq("user_id", user.id).eq("program_id", program_id).maybeSingle();
    if (!had) await db.from("applications").insert({ user_id: user.id, program_id, status: "dropped" });
    else if (had.status === "shortlisted") await db.from("applications").update({ status: "dropped" }).eq("id", had.id);
  }
  return { ok: true };
}

// the Home Screen widget and the Lock Screen: the one thing that's theirs, who's at work, and the next date
export async function widgetView(auth: Auth) {
  const h = await homeView(auth);
  const line = (h.agents.lines[0] ?? null) as (typeof h.agents.lines)[number] | null; // nobody's at work in a new account
  return { today: h.today, state: h.state, lead: h.lead, next: h.next.slice(0, 3), agents: { count: h.agents.count, line }, deadlines: h.deadlines.slice(0, 3), counts: h.counts, move: h.move };
}
