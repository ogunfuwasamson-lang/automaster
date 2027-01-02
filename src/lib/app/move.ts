import "server-only";
import type { Auth } from "@/lib/app/http";
import { schoolBook, todayIso, type School } from "@/lib/app/shared";
import { admin } from "@/lib/supabase/admin";
import { aiStatus } from "@/lib/ai-health";
import { FUNDING_PURPOSES } from "@/lib/billing";
import { destinationFor } from "@/lib/destinations";
import { visaSteps } from "@/lib/journey-steps";
import { loadMove } from "@/lib/move-data";
import { dayLabel, shift, type MoveTask, type Track } from "@/lib/move-plan";
import { trackTiles, visaDay, visaNote } from "@/lib/move-ui";
import type { CityPick, TripOption } from "@/lib/move-types";
import { MAX_SPONSORS } from "@/lib/sponsors";
import { SITE } from "@/lib/site";

// after a yes: the offers side by side, then the move itself (money, visa, travel, the new city). the plan and its
// wording are the website's own (lib/move-data, lib/move-plan); this gives each school its look and leaves the
// drawing to the phone

const DRAFTS = [...new Set(["sponsor_request", "sponsor_followup", "offer_decline", "deferral_request", "deposit_waiver", "payment_plan", "loci", ...FUNDING_PURPOSES])];

export async function moveView({ sb, user }: Auth) {
  const uid = user.id;
  const db = admin();
  const [m, ai, book, profQ, linkQ, mailQ, draftsQ, appsQ] = await Promise.all([
    loadMove(uid),
    aiStatus().catch(() => ({ down: false, since: null })),
    schoolBook(sb),
    db.from("profiles").select("scam_shield, portal_details").eq("id", uid).maybeSingle(),
    db.from("progress_links").select("token").eq("user_id", uid).is("revoked_at", null).limit(1).maybeSingle(),
    db.from("mail_accounts").select("status, scopes").eq("user_id", uid).maybeSingle(),
    sb.from("messages").select("id, subject, purpose, body").eq("direction", "out").eq("status", "draft").in("purpose", DRAFTS).order("created_at", { ascending: false }).limit(12),
    sb.from("applications").select("id, decision, decision_at, programs(name, schools(id, name, city, country))").in("status", ["admitted", "accepted", "declined", "waitlisted", "rejected"]).limit(50),
  ]);
  const schools = new Map<string, School>();
  for (const a of (appsQ.data ?? []) as unknown as { id: string; programs: { schools: { id: string; name: string; city: string | null; country: string | null } } | null }[]) if (a.programs) schools.set(a.id, book.of(a.programs.schools));
  const offers = m.offers.rows.map((o) => ({
    applicationId: o.id,
    school: schools.get(o.id) ?? null,
    programme: o.programme.split(" (")[0],
    status: o.status,
    verified: o.verified,
    aid: o.aidUsd,
    tuition: o.tuitionUsd,
    living: o.living,
    livingFrom: o.livingSource,
    year: o.netYearUsd,
    total: o.totalUsd,
    years: o.years,
    acceptBy: o.acceptBy,
    days: o.replyDays,
    starts: o.startDate,
    flags: o.flags,
    work: o.dest.work,
    after: o.dest.postStudy,
    afterUrl: o.dest.postStudyUrl,
  }));
  const base = { today: todayIso(), paused: ai.down, offers, cheapest: m.offers.cheapest, line: m.offers.line };
  const d = m.destination;
  const p = m.plan;
  if (!d || !p) return { ...base, plan: null };

  const dest = destinationFor(d.country, d.city || d.school);
  const visa = visaSteps(d.country);
  const facts = m.settings?.facts ?? {};
  const city = m.settings?.city || d.city || d.school.split(",")[0];
  const det = (profQ.data?.portal_details ?? {}) as Record<string, string | undefined>;
  const drafts = (draftsQ.data ?? []) as { id: string; subject: string | null; purpose: string; body: string | null }[];
  const sponsorDraft = drafts.find((x) => x.purpose === "sponsor_request");
  const task = (t: MoveTask) => ({
    key: t.key,
    title: t.title,
    detail: t.detail ?? null,
    due: t.due,
    owner: t.owner,
    state: t.state,
    track: t.track,
    stage: t.stage,
    step: t.step,
    tick: !t.auto,
    cta: t.cta ?? null,
    href: t.cta === "Read and send" && sponsorDraft ? `/messages?m=${sponsorDraft.id}` : (t.href ?? null),
    url: t.cta === "Sign up" && d.facts.pickup_url ? d.facts.pickup_url : t.cta === "See your options" && d.facts.housing_url ? d.facts.housing_url : (t.official ?? null),
  });
  const { data: awards } = await sb.from("user_funding").select("id, status, funding_opportunities(name, amount_note, deadline, url)").eq("application_id", d.id).limit(20);
  const granted = p.tasks.find((t) => t.key === "visa.granted")?.state === "done";
  const fly = m.trips.flights.find((f) => f.chosen_at && f.starts_at)?.starts_at ?? null;
  const trip = (o: TripOption) => ({ id: o.id, kind: o.kind, title: o.title, detail: o.detail, price: o.price, currency: o.currency, starts: o.starts_at, ends: o.ends_at, url: o.url, chosen: !!o.chosen_at, source: o.source,
    via: (o.raw?.via ?? []).map((v) => ({ city: v.city, code: v.code, lands: v.arrive_at || null, leaves: v.depart_at || null })), takes: o.raw?.takes ?? null, bags: o.raw?.bags ?? null, change: o.raw?.change ?? null, cancel: o.raw?.cancel ?? null });
  const pick = (c: CityPick) => ({ id: c.id, kind: c.kind, title: c.title, starts: c.starts_at, venue: c.venue, url: c.url, price: c.price_note });
  const visaDue = p.tasks.find((t) => t.key === "visa.apply" || t.key === "visa.form")?.due ?? p.visa.applyBy;
  return {
    ...base,
    plan: {
      applicationId: d.id,
      school: schools.get(d.id) ?? null,
      programme: d.programme.split(" (")[0],
      city,
      country: d.country,
      accepted: p.accepted,
      acceptedAt: m.acceptedAt,
      status: p.status,
      countdown: p.countdown,
      starts: p.startDate,
      guessed: p.guessed, // the first day isn't known: what the tasks' dates are worked back from until it is
      orientation: p.orientation,
      arriveBy: p.arriveBy,
      // the pass: at most four dates that matter
      dates: [
        visaDay(p),
        fly ? { label: "You fly", value: dayLabel(fly), date: fly.slice(0, 10) } : p.arriveBy ? { label: "Land by", value: dayLabel(p.arriveBy), date: p.arriveBy } : null,
        p.orientation && p.orientation !== p.startDate ? { label: "Orientation", value: dayLabel(p.orientation), date: p.orientation } : null,
        p.startDate ? { label: "First class", value: dayLabel(p.startDate), date: p.startDate } : null,
      ].filter((x) => !!x),
      tiles: trackTiles({ plan: p, today: m.today, gapUsd: m.gapUsd, cheapest: cheapest(m.trips.flights), homeAirport: m.settings?.home_airport ?? null, city, events: m.city.events.length }).map((t) => ({ track: t.track, label: t.label, status: t.status, main: t.main, detail: t.detail })),
      tracks: p.tracks,
      next: p.next.map(task),
      working: ai.down ? [] : p.agentsOn.map((t) => t.title),
      tasks: p.tasks.map(task),
      feed: m.feed,
    },
    money: {
      year: m.money?.year ?? null,
      rows: m.money?.rows ?? [],
      proof: m.money?.proof ?? null,
      gap: m.gapUsd,
      budget: m.budgetUsd,
      pledged: m.pledgesUsd,
      deposit: d.facts.deposit_usd ?? null,
      depositDue: d.facts.deposit_due ?? null,
      // the ones still open: an award they won is in the aid, and one they lost can't close the gap
      awards: ((awards ?? []).filter((a) => !["awarded", "not_awarded", "not_for_me"].includes(a.status as string)) as unknown as { id: string; status: string; funding_opportunities: { name: string; amount_note: string | null; deadline: string | null; url: string | null } | null }[]).flatMap((a) => (a.funding_opportunities ? [{ id: a.id, name: a.funding_opportunities.name, amount: a.funding_opportunities.amount_note, deadline: a.funding_opportunities.deadline, url: a.funding_opportunities.url }] : [])),
      sponsors: m.sponsors.map((s) => ({ id: s.id, name: s.name, email: s.email, relationship: s.relationship, organization: s.organization, role: s.role, status: s.status, messageId: s.message_id, reply: s.reply_summary, pledge: s.pledge_usd, at: s.last_contacted_at })),
      sponsorsMost: MAX_SPONSORS,
      ideas: (facts.sponsor_ideas ?? []).map((s) => ({ name: s.organization, who: s.who, why: s.why, url: s.programme_url })),
      hasWork: m.hasWork,
    },
    visa: {
      name: visa.name,
      word: p.visa.word,
      document: dest.visaDoc,
      granted,
      applyBy: visaDue,
      expected: p.visa.expected,
      decisionBy: p.visa.decisionBy,
      waitWeeks: p.visa.waitWeeks,
      processingWeeks: p.visa.processingWeeks,
      checked: p.visa.checked,
      risk: p.visa.risk,
      overdue: p.visa.overdue, // the day it was likely has passed: has it come?
      note: visaNote(p, { country: dest.name, school: d.school.split(",")[0] }), // what to do about its timing, in words
      url: dest.visaUrl,
      bookUrl: facts.visa?.book_url || dest.bookUrl || null,
      steps: p.tasks.filter((t) => t.track === "visa").map(task),
      facts: facts.visa ? { where: facts.visa.where, wait: facts.visa.wait, processing: facts.visa.processing, fees: facts.visa.fees, documents: facts.visa.documents, notes: facts.visa.notes, checkedAt: facts.visa.checked_at } : null,
      answers: facts.visa_answers?.md ?? null,
      statement: facts.visa_statement?.md ?? null,
      letter: facts.sponsor_letter?.md ?? null,
      refusal: facts.refusal ? { reasons: facts.refusal.reasons, fix: facts.refusal.fix, reapply: facts.refusal.reapply } : null,
      practised: m.practiced,
      passportExpiry: det.passport_expiry ?? null,
    },
    travel: {
      from: m.settings?.home_airport ?? null,
      to: m.settings?.dest_airport ?? null,
      mode: m.settings?.booking_mode ?? null,
      flights: m.trips.flights.map(trip),
      stays: m.trips.stays.map(trip),
      cars: dest.carCountry ? m.trips.cars.map(trip) : [],
      booking: m.trips.booking ? { provider: m.trips.booking.provider, status: m.trips.booking.status, payUrl: m.trips.booking.pay_url, price: m.trips.booking.price, currency: m.trips.booking.currency, note: m.trips.booking.note } : null,
      prices: m.trips.watch,
      steps: p.tasks.filter((t) => t.track === "travel").map(task),
      traveller: { name: [det.legal_first_name, det.legal_middle_name, det.legal_last_name].filter(Boolean).join(" ") || null, dob: det.date_of_birth ?? null, email: det.email ?? user.email ?? null, phone: det.phone ?? null, nationality: det.passport_country ?? m.citizenship ?? null, gender: det.gender ?? null },
      pickup: d.facts.pickup === "offered" ? { note: d.facts.pickup_note ?? null, url: d.facts.pickup_url ?? null } : null,
      housingUrl: d.facts.housing_url ?? null,
      housingBy: d.facts.housing_deadline ?? null,
      from14: p.arriveBy ? shift(p.arriveBy, -14) : null,
    },
    city: {
      name: city,
      events: m.city.events.map(pick),
      places: m.city.places.map(pick),
      guide: facts.guide?.md ?? null,
      career: facts.career?.md ?? null,
      pack: facts.pack?.md ?? null,
      steps: p.tasks.filter((t) => t.track === "settle").map(task),
      work: dest.work,
      workUrl: dest.workUrl,
      after: dest.postStudy,
      health: dest.health,
    },
    drafts: drafts.map((x) => ({ id: x.id, subject: x.subject, purpose: x.purpose, opening: (x.body ?? "").replace(/\s+/g, " ").trim().slice(0, 160) })),
    scamShield: { on: !!profQ.data?.scam_shield, mail: mailQ.data?.status === "active" && String(mailQ.data.scopes ?? "").includes("gmail.readonly") },
    family: linkQ.data?.token ? { url: `${SITE.url}/p/${linkQ.data.token as string}` } : null,
  };
}

function cheapest(flights: TripOption[]): string | null {
  const f = flights.filter((x) => x.price != null).sort((a, b) => a.price! - b.price!)[0];
  if (!f) return null;
  return (f.currency ?? "USD") === "USD" ? `$${Math.round(f.price!).toLocaleString("en-US")}` : `${f.currency} ${Math.round(f.price!).toLocaleString("en-US")}`;
}

export type MoveTracks = Track;
