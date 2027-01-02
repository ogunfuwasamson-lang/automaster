import "server-only";
import { admin } from "@/lib/supabase/admin";
import { loadProfile, searchFields } from "@/lib/profile";
import { levelDoubt } from "@/lib/level-check";
import { calledFrom } from "@/lib/names";
import { CHANCE_COLUMNS, chanceOf, factsOf, type ChanceFacts } from "@/lib/chance";
import { cleanName, cleanSchool } from "@/lib/match-rules";
import { tuitionFree } from "@/lib/tuition";
import { offline } from "@/lib/offline";
import { standing, type Round } from "@/lib/deadline";
import { checkedDate } from "@/lib/checked-dates";
import { instantMatches } from "@/lib/matches";
import { asksFor, type CatalogRow, headsUp, isoOf, onlyFor, paysOnly, percentOff, placeBy, wantsOf } from "@/lib/funding-catalog";
import { bestAwards, openAwards, place, placeAwards, studentSchools, type CatalogMatch } from "@/lib/funding-match";
import { bestEmail, bestText, kept, pickAwards, pickProgrammes, type Best, type BestAward, type BestProgramme } from "@/lib/best-rules";
import { emailHtml } from "@/lib/email-layout";
import { sendSystem, systemMailReady } from "@/lib/mailer";
import { isOptedOut, unsubscribeUrl } from "@/lib/broadcast";
import { teamIds } from "@/lib/team";
import { notify } from "@/lib/notify";
import { logEvent } from "@/lib/events";
import { SITE } from "@/lib/site";

// one message to a student about the two programmes and the two scholarships to start with (founder, 28 dec 2026). it's
// a "mail" job (agents/system best_matches), so it goes out while the AI rests: no model picks or writes anything.
//   - a student who has told us their level and regions: the top of their own list, and the awards they may apply for
//   - one who hasn't: which two answers are missing, and awards open to them whatever they choose
// sent once per campaign to an address its owner has confirmed. the event it leaves carries the picks: the WhatsApp
// message (lib/whatsapp-server sweep) says the same four things
export const LISTED = ["shortlisted", "researching", "preparing", "ready_for_review", "packet_approved"];
const PLACED = ["admitted", "accepted", "waitlisted", "enrolled"];

type AppRow = { id: string; status: string; target_deadline: string | null; created_at: string; programs: (Omit<ChanceFacts, "school"> & { id: string; deadlines: Round[] | null; funding_signals: { full_funding_realistic?: string; summary?: string | null } | null; schools: { name: string; country: string | null; region: string | null } | null }) | null };

// how sure we are of the day (lib/deadline). one no school row has is the student's own, or the school has changed it since
const trust = (rounds: Round[] | null, day: string | null) => (day ? (standing(rounds, day) ?? { sure: false, form: false }) : {});
const fundingWords = (ff: string | null | undefined, free = false) => (free ? "No tuition to pay, only a contribution each semester" : ff === "likely" ? "A fully funded option is on file" : ff === "possible" ? "Funding is possible here" : null);

export async function bestFor(userId: string, now = new Date()): Promise<{ best: Best; placed: boolean; picks: CatalogMatch[] }> {
  const db = admin();
  const today = now.toISOString().slice(0, 10);
  const [{ data: row, error }, { data: apps }, awards] = await Promise.all([
    db.from("profiles").select("full_name, billing_country, profile, portal_details").eq("id", userId).single(),
    db.from("applications").select(`id, status, target_deadline, created_at, programs(id, ${CHANCE_COLUMNS}, schools(name, country, region))`).eq("user_id", userId).order("created_at").limit(300),
    openAwards(now.getTime()),
  ]);
  if (error) throw new Error(`best matches: ${error.message}`);
  const p = loadProfile(row.profile);
  const setup = !p.goals.study_level || !(p.preferences.regions ?? []).length;
  const rows = (apps ?? []) as unknown as AppRow[];

  let programmes: BestProgramme[] = [];
  if (!setup) {
    programmes = pickProgrammes(
      rows
        .filter((a) => LISTED.includes(a.status) && a.programs && a.programs.degree !== "Scholarship")
        .map((a) => ({ a, read: checkedDate(a.programs!.id, today) }))
        .filter((x) => !x.read?.out)
        .map(({ a, read }) => ({
          id: a.id,
          name: cleanName(a.programs!.name),
          school: cleanSchool(a.programs!.schools?.name ?? ""),
          country: a.programs!.schools?.country ?? null,
          deadline: read?.date ?? a.target_deadline,
          ...(read?.date ? { sure: true, moved: !!a.target_deadline && a.target_deadline !== read.date } : { ...trust(a.programs!.deadlines, a.target_deadline), ...(read?.doubt ? { sure: false } : {}) }),
          band: chanceOf(p, factsOf(a.programs!), today).band,
          funding: fundingWords(a.programs!.funding_signals?.full_funding_realistic, tuitionFree(a.programs!)),
          free: tuitionFree(a.programs!),
        }))
        .filter((x) => x.school),
      today,
    );
    // a thin list: the next best the checked library has for them
    if (programmes.length < 2) {
      const more = (await instantMatches(userId, 6).catch(() => []))
        .map((m) => ({ m, read: checkedDate(m.programId, today) }))
        .filter((x) => !x.read?.out)
        .map(({ m, read }): BestProgramme => ({ id: null, name: m.program, school: cleanSchool(m.school), country: m.country, ...(read?.date ? { deadline: read.date, sure: true } : { deadline: m.deadline?.date ?? null, sure: read?.doubt ? false : m.deadline?.sure, form: m.deadline?.form, some: m.deadline?.some }), band: m.chance?.band ?? null, free: m.tuition === 0, funding: m.tuition === 0 ? fundingWords(null, true) : m.funding === "fully funded option" ? fundingWords("likely") : m.funding ? fundingWords("possible") : null }))
        .filter((m) => !programmes.some((x) => x.school.toLowerCase() === m.school.toLowerCase()));
      programmes = [...programmes, ...pickProgrammes(more, today, 2 - programmes.length)];
    }
  }

  // their passport decides which awards are open to them. when they haven't said, the country they use Ivyward from
  // stands in, and the message names the rule ("for citizens of Ethiopia") so they can tell at once if it isn't theirs
  const told = isoOf(p.identity.citizenship) ?? isoOf(p.identity.other_citizenship);
  const from = told ?? isoOf(row.billing_country as string | null);
  const like = { ...p, identity: { ...p.identity, citizenship: p.identity.citizenship || from } };
  const pool = setup && !p.goals.study_level ? awards.filter((r) => !r.levels.length || (r.levels.includes("bachelor") && r.levels.includes("master"))) : awards;
  const matches = bestAwards(pool, like, setup ? [] : await studentSchools(userId).catch(() => []), today, 60);
  const byId = new Map(matches.map((m) => [m.row.id, m]));
  const extra = await details(matches.map((m) => m.row.id));
  const { workYears } = wantsOf(like, [], today);
  const chosen = pickAwards(matches.map((m) => awardOf(m, extra.get(m.row.id), from, workYears ?? null, today)), today);
  return {
    best: { first: calledFrom(row.portal_details, p.identity.full_name || (row.full_name as string | null), p.identity.citizenship), programmes, awards: chosen, setup, subject: !setup && !programmes.length && !searchFields(p).length, doubt: levelDoubt(p, today) },
    placed: rows.some((a) => PLACED.includes(a.status)),
    picks: chosen.map((c) => byId.get(c.id)!).map((m) => (told || !m.row.nationalities.length ? m : { ...m, why: `for citizens of ${place(from) ?? "some countries"}: check that's you; ${m.why}` })),
  };
}

type Extra = { id: string; covers: string[] | null; opens_on: string | null; application_mode: string | null; url: string | null; apply_url: string | null };
async function details(ids: string[]): Promise<Map<string, Extra>> {
  if (!ids.length) return new Map();
  const { data } = await admin().from("funding_opportunities").select("id, covers, opens_on, application_mode, url, apply_url").in("id", ids);
  return new Map(((data ?? []) as Extra[]).map((x) => [x.id, x]));
}

function awardOf(m: CatalogMatch, x: Extra | undefined, iso: string | null, workYears: number | null, today: string): BestAward {
  const r: CatalogRow = m.row;
  const mine = iso && r.nationalities.includes(iso) ? place(iso) : null;
  return {
    id: r.id,
    name: r.name.length > 90 ? `${r.name.slice(0, 88).trimEnd()}…` : r.name,
    sponsor: r.sponsor,
    deadline: r.deadline,
    opens: x?.opens_on ?? null,
    place: placeBy(r),
    full: r.full_funding === true,
    amountUsd: r.amount_usd,
    off: percentOff(r),
    pays: paysOnly(r),
    headsUp: headsUp(r, today),
    shut: offline(x?.apply_url ?? x?.url, today),
    covers: x?.covers ?? [],
    who: mine ? `For citizens of ${mine}${r.nationalities.length > 1 ? " and some other countries" : ""}.` : r.nationalities.length || r.intl_eligible !== true ? null : "Open to international students.",
    score: m.score,
    needs: asksFor(r, { workYears }),
    only: onlyFor(r),
    nominated: x?.application_mode === "nomination",
    anytime: r.status === "rolling",
    automatic: x?.application_mode === "automatic",
    at: r.institution,
    where: r.host_countries.length === 1 ? place(r.host_countries[0]) : null,
    outside: m.outside ? ((r.host_countries.length === 1 ? place(r.host_countries[0]) : null) ?? "another part of the world") : null,
  };
}

export type Sent = { skipped?: string; setup?: boolean; programmes?: number; awards?: number; email?: boolean; picks?: unknown };

export async function sendBest(userId: string, o: { campaign: string; dry?: boolean; team?: boolean }, now = new Date()): Promise<Sent> {
  const db = admin();
  const [{ data: u }, off, team, { data: before }, { data: wa }] = await Promise.all([
    db.auth.admin.getUserById(userId),
    isOptedOut(userId),
    teamIds(),
    db.from("events").select("id").eq("user_id", userId).eq("action", "matches.sent").eq("context->>campaign", o.campaign).limit(1),
    db.from("whatsapp_contacts").select("status").eq("user_id", userId).maybeSingle(),
  ]);
  const user = u?.user as { email?: string; email_confirmed_at?: string | null; banned_until?: string | null } | null;
  if (!user) return { skipped: "no account" };
  if (user.banned_until && Date.parse(user.banned_until) > now.getTime()) return { skipped: "account closed" };
  if (team.has(userId) !== !!o.team) return { skipped: o.team ? "not on the team" : "team account" };
  if (before?.length) return { skipped: "already sent" };
  // an address nobody has confirmed may not be theirs: it's never written to
  const mail = !!user.email && !!user.email_confirmed_at && !off;
  if (!mail && wa?.status !== "active") return { skipped: off ? "turned these emails off" : "never confirmed their email" };
  const { best, placed, picks } = await bestFor(userId, now);
  if (placed) return { skipped: "has an answer from a school already" };
  if (!best.setup && !best.programmes.length && !best.awards.length) return { skipped: "nothing to show yet" };
  const said = kept(best);
  if (o.dry) return { setup: best.setup, programmes: best.programmes.length, awards: best.awards.length, email: mail, picks: { ...said, first: !!best.first, lines: best.awards.map((a) => a.who) } };

  // the two awards are on their Scholarships tab when they get there
  await placeAwards(userId, picks).catch(() => 0);
  const today = now.toISOString().slice(0, 10);
  if (mail && systemMailReady()) {
    const m = bestEmail(best, today, SITE.url);
    const stop = unsubscribeUrl(userId);
    await sendSystem({
      to: user.email!,
      subject: m.subject,
      text: bestText(best, today, SITE.url, stop),
      html: emailHtml({ preheader: m.preheader, kicker: best.setup ? "Your matches are waiting" : "Your best matches", headline: m.headline, blocks: m.blocks, footer: m.footer, manageUrl: `${SITE.url}/settings`, unsubscribeUrl: stop }),
      unsubscribeUrl: stop,
      tag: "matches",
    });
    // this morning's digest would be a second email saying less
    await db.from("profiles").update({ last_digest_at: now.toISOString() }).eq("id", userId);
  }
  await logEvent({ userId, actor: "system", action: "matches.sent", channel: mail ? "email" : "whatsapp", context: { campaign: o.campaign, email: mail, ...said } });
  if (!best.setup)
    await notify({
      userId,
      key: `matches:${o.campaign}`,
      kind: "shortlist",
      title: "Start with your best matches",
      body: [...best.programmes.map((p) => `${p.name} at ${p.school}`), ...best.awards.map((a) => a.name)].join(". ") + ".",
      href: best.programmes[0]?.id ? `/applications/${best.programmes[0].id}` : "/shortlist",
      actionLabel: "Open the first one",
    }).catch(() => {});
  return { setup: best.setup, programmes: best.programmes.length, awards: best.awards.length, email: mail };
}
