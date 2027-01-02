import "server-only";
import { guessStart } from "@/lib/ahead";
import { admin } from "@/lib/supabase/admin";
import { loadProfile } from "@/lib/profile";
import { VERIFIED } from "@/lib/admission-rules";
import { usStudyBlocked } from "@/lib/us-visa-suspension";
import { movePlan, type MovePlan } from "@/lib/move-plan";
import { compareOffers, fundingGap, offerRow, type Offer, type OfferRow } from "@/lib/offers";
import type { CityPick, MoveFacts, MoveSettings, OfferFacts, SponsorRow, TripBooking, TripOption } from "@/lib/move-types";
import { moneyView, type MoneyView } from "@/lib/move-money";
import { FEED_ACTIONS, feedLines, type FeedEvent, type FeedLine } from "@/lib/move-feed";
import { tuitionOf } from "@/lib/tuition";

// everything about an applicant's admissions and their move, in one read: for the dashboard, the Move page, the
// daily planning pass and WhatsApp. the destination is the offer they accepted, else their confirmed admission with
// the most aid (lib/journey-map destinationOf)

export type MoveData = {
  today: string;
  offers: ReturnType<typeof compareOffers>;
  destination: (OfferRow & { facts: OfferFacts }) | null;
  plan: MovePlan | null;
  settings: MoveSettings | null;
  trips: { flights: TripOption[]; stays: TripOption[]; cars: TripOption[]; booking: TripBooking | null; watch: { day: string; low: number; currency: string }[] };
  sponsors: SponsorRow[];
  city: { events: CityPick[]; places: CityPick[] };
  gapUsd: number | null;
  budgetUsd: number | null;
  pledgesUsd: number;
  practiced: boolean;
  hasWork: boolean;
  citizenship: string | null;
  acceptedAt: string | null; // when they accepted the destination's offer
  feed: FeedLine[]; // what the agents did lately, in plain words
  money: MoneyView | null; // the year's costs, what's due when, proof of funds
};

type AppRow = {
  id: string;
  status: string;
  accepted_at?: string | null;
  decision_at?: string | null;
  aid_offered: { amount_usd?: number; accept_by?: string | null } | null;
  offer_facts: OfferFacts | null;
  programs: { name: string; duration_months: number | null; tuition_usd: number | null; funding_signals?: { summary?: string | null; tuition_basis?: string | null } | null; schools: { name: string; city: string | null; country: string | null } } | null;
};

const date = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null);

export async function loadMove(userId: string, now = new Date()): Promise<MoveData> {
  const db = admin();
  const today = now.toISOString().slice(0, 10);
  const [{ data: apps }, { data: prof }] = await Promise.all([
    db.from("applications").select("id, status, aid_offered, offer_facts, accepted_at, decision_at, programs(name, duration_months, tuition_usd, funding_signals, schools(name, city, country))").eq("user_id", userId).in("status", ["admitted", "accepted", "declined"]).limit(50),
    db.from("profiles").select("profile, portal_details").eq("id", userId).maybeSingle(),
  ]);
  const rows = ((apps ?? []) as unknown as AppRow[]).filter((a) => a.programs);
  const profile = loadProfile(prof?.profile);
  const details = (prof?.portal_details ?? {}) as Record<string, string | undefined>;
  const citizenship = profile.identity.citizenship || details.passport_country || null;
  const blocked = !!usStudyBlocked(citizenship, profile.identity.other_citizenship);
  const ids = rows.map((r) => r.id);
  const { data: ver } = ids.length ? await db.from("outcomes").select("application_id").in("application_id", ids).eq("label", VERIFIED) : { data: [] };
  const verified = new Set((ver ?? []).map((v) => v.application_id as string));

  const offerOf = (a: AppRow): Offer => {
    const f = a.offer_facts ?? {};
    return {
      id: a.id,
      school: a.programs!.schools.name,
      programme: a.programs!.name,
      country: a.programs!.schools.country,
      city: a.programs!.schools.city,
      status: a.status,
      verified: verified.has(a.id),
      aidUsd: Number(a.aid_offered?.amount_usd) || 0,
      tuitionUsd: f.tuition_usd_year ?? tuitionOf(a.programs!)?.yearUsd ?? null,
      livingUsd: f.living_usd_year ?? null,
      months: a.programs!.duration_months,
      acceptBy: date(a.aid_offered?.accept_by) ?? date(f.accept_by),
      startDate: date(f.start_date),
      usBlocked: blocked,
    };
  };
  const offers = compareOffers(rows.map(offerOf), today);
  const accepted = rows.find((a) => a.status === "accepted");
  const best = rows.filter((a) => a.status === "admitted" && verified.has(a.id)).sort((x, y) => (Number(y.aid_offered?.amount_usd) || 0) - (Number(x.aid_offered?.amount_usd) || 0))[0];
  const destRow = accepted ?? best ?? null;
  const empty: MoveData = { today, offers, destination: null, plan: null, settings: null, trips: { flights: [], stays: [], cars: [], booking: null, watch: [] }, sponsors: [], city: { events: [], places: [] }, gapUsd: null, budgetUsd: profile.funding.annual_budget_usd, pledgesUsd: 0, practiced: false, hasWork: profile.work.length > 0, citizenship, acceptedAt: null, feed: [], money: null };
  if (!destRow) return empty;
  const destination = { ...offerRow(offerOf(destRow), today), facts: destRow.offer_facts ?? {} };
  const id = destRow.id;

  const since = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: plan }, { data: docs }, { data: marks }, { data: sponsors }, { data: options }, { data: booking }, { data: watch }, { count: practice }, { data: arts }, { data: seen }, { data: recent }] = await Promise.all([
    db.from("move_plans").select("application_id, city, country, start_date, orientation_date, arrive_by, home_airport, dest_airport, booking_mode, facts").eq("application_id", id).maybeSingle(),
    db.from("documents").select("kind, intake:extracted->offer->>intake, school:extracted->offer->>school").eq("user_id", userId),
    db.from("events").select("context, created_at").eq("user_id", userId).eq("action", "journey.step").eq("application_id", id).order("created_at", { ascending: true }).limit(1000),
    db.from("sponsor_contacts").select("id, name, email, relationship, organization, role, ask, status, message_id, reply_summary, pledge_usd, pledge_note, last_contacted_at").eq("user_id", userId).order("created_at"),
    db.from("trip_options").select("id, kind, source, title, detail, price, currency, starts_at, ends_at, url, offer_ref, raw, chosen_at, created_at").eq("application_id", id).order("created_at", { ascending: false }).limit(60),
    db.from("trip_bookings").select("id, provider, status, pay_url, price, currency, note, created_at").eq("application_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("price_watch").select("day, low, currency").eq("application_id", id).gte("day", since).order("day"),
    db.from("practice_turns").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "visa").eq("role", "applicant"),
    db.from("artifacts").select("kind").eq("application_id", id),
    db.from("events").select("action").eq("user_id", userId).eq("application_id", id).in("action", ["funding.plan_drafted", "funding.admit_scholarships", "travel.searching"]).limit(50),
    db.from("events").select("action, actor, context, created_at").eq("user_id", userId).in("action", FEED_ACTIONS).gte("created_at", new Date(now.getTime() - 30 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(40),
  ]);
  const settings = (plan as MoveSettings | null) ?? null;
  const facts = (settings?.facts ?? {}) as MoveFacts;
  const set = new Set<string>();
  const days: Record<string, string> = {}; // the day each was first ticked
  for (const m of marks ?? []) {
    const c = (m.context ?? {}) as { key?: string; done?: boolean };
    const k = c.key?.startsWith(`${id}:`) ? c.key.slice(id.length + 1) : null;
    if (!k) continue;
    if (c.done) {
      set.add(k);
      days[k] ??= String(m.created_at).slice(0, 10);
    } else {
      set.delete(k);
      delete days[k];
    }
  }
  const kinds = new Set((docs ?? []).map((d) => d.kind as string));
  const opts = (options ?? []) as TripOption[];
  // the latest search of each kind (a new search replaces the last; older rows stay for the record)
  const latest = (kind: TripOption["kind"]) => {
    const xs = opts.filter((o) => o.kind === kind);
    const at = xs[0]?.created_at.slice(0, 16);
    return xs.filter((o) => o.created_at.slice(0, 16) === at && o.source !== "links").concat(xs.filter((o) => o.created_at.slice(0, 16) === at && o.source === "links"));
  };
  const flights = latest("flight");
  const priced = flights.filter((f) => f.price != null).sort((a, b) => Number(a.price) - Number(b.price));
  const pledgesUsd = ((sponsors ?? []) as SponsorRow[]).reduce((s, r) => s + (r.status === "pledged" ? Number(r.pledge_usd) || 0 : 0), 0);
  const gapUsd = fundingGap({ netYearUsd: destination.netYearUsd, budgetUsd: profile.funding.annual_budget_usd, pledgesUsd, years: destination.years });
  const city = settings?.city || destination.city;
  const cityKey = cityKeyOf(city, destination.country);
  const [{ data: events }, { data: places }] = cityKey
    ? await Promise.all([
        db.from("city_picks").select("id, kind, title, starts_at, venue, url, price_note, tags").eq("city", cityKey).in("kind", ["event", "career"]).gte("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 21 * 86_400_000).toISOString()).order("starts_at").limit(30),
        db.from("city_picks").select("id, kind, title, starts_at, venue, url, price_note, tags").eq("city", cityKey).in("kind", ["place", "community"]).limit(40),
      ])
    : [{ data: [] }, { data: [] }];
  const acts = new Set((seen ?? []).map((e) => e.action as string));
  const sp = (sponsors ?? []) as SponsorRow[];
  // the start the offer letter names, for the days before anyone has read the school's pages
  const first = destination.school.toLowerCase().replace(/^the /, "").split(/[\s,]+/)[0];
  const letter = ((docs ?? []) as unknown as { kind: string; intake?: string | null; school?: string | null }[]).filter((x) => x.kind === "admission_letter" && x.intake && (!x.school || x.school.toLowerCase().includes(first))).at(-1);
  const p = movePlan({
    today,
    guess: guessStart(destination.country, { intake: letter?.intake, term: profile.goals.target_term, today }),
    dest: { id, school: destination.school, programme: destination.programme, country: destination.country, city, status: destRow.status, acceptBy: destination.acceptBy, acceptedAt: destRow.accepted_at ?? null, offerAt: destRow.decision_at ?? null },
    startDate: settings?.start_date ?? destination.startDate,
    orientationDate: settings?.orientation_date ?? date(destination.facts.orientation_date),
    arriveBy: settings?.arrive_by ?? null,
    months: destination.months,
    usBlocked: blocked && destination.dest.key === "us",
    passportExpiry: details.passport_expiry ?? null,
    docs: kinds,
    marks: set,
    days,
    funding: {
      planned: acts.has("funding.plan_drafted") || (arts ?? []).some((a) => a.kind === "funding_plan"),
      awardsChecked: acts.has("funding.admit_scholarships"),
      gapUsd,
      hasWork: profile.work.length > 0,
      sponsorsAdded: sp.length,
      sponsorsSent: sp.filter((s) => ["sent", "followed_up", "replied", "pledged", "declined"].includes(s.status)).length,
      sponsorsPledged: sp.filter((s) => s.status === "pledged").length,
      waiverAsked: set.has("funding.waiver"),
    },
    travel: {
      homeAirport: settings?.home_airport ?? null,
      flightOptions: flights.length,
      cheapest: priced[0] ? `${priced[0].currency ?? "USD"} ${Math.round(Number(priced[0].price)).toLocaleString("en-US")}` : null,
      flightBooked: booking?.status === "paid" || booking?.status === "booked",
      awaitingPayment: booking?.status === "awaiting_payment",
      stayOptions: latest("stay").length + latest("rental").length,
      pickup: destination.facts.pickup === "offered" || destination.facts.pickup === "none" ? destination.facts.pickup : null,
      pickupNote: destination.facts.pickup_note ?? null,
      housingDeadline: date(destination.facts.housing_deadline),
      searching: acts.has("travel.searching") && !flights.length,
    },
    settle: { packReady: !!facts.pack, guideReady: !!facts.guide, events: (events ?? []).length, careerReady: !!facts.career },
    practiced: (practice ?? 0) > 0,
    visaAnswersReady: !!facts.visa_answers,
    visaTimes: facts.visa ? { wait: facts.visa.wait ?? null, processing: facts.visa.processing ?? null } : null,
  });
  const money = moneyView({
    plan: p,
    country: destination.country,
    city: city || destination.school,
    tuitionUsd: destination.tuitionUsd,
    livingUsd: destination.living,
    aidUsd: destination.aidUsd,
    budgetUsd: profile.funding.annual_budget_usd,
    pledgesUsd,
    years: destination.years,
    gapUsd,
    depositUsd: destination.facts.deposit_usd ?? null,
    waiverAsked: set.has("funding.waiver"),
    visaFees: facts.visa?.fees ?? [],
    cheapestFlight: priced[0] ? { price: Number(priced[0].price), currency: priced[0].currency ?? "USD" } : null,
  });
  return {
    today,
    offers,
    destination,
    plan: p,
    settings,
    trips: { flights, stays: [...latest("stay"), ...latest("rental")], cars: latest("car"), booking: (booking as TripBooking | null) ?? null, watch: (watch ?? []).map((w) => ({ day: w.day as string, low: Number(w.low), currency: w.currency as string })) },
    sponsors: sp,
    city: { events: (events ?? []) as CityPick[], places: (places ?? []) as CityPick[] },
    gapUsd,
    budgetUsd: profile.funding.annual_budget_usd,
    pledgesUsd,
    practiced: (practice ?? 0) > 0,
    hasWork: profile.work.length > 0,
    citizenship,
    acceptedAt: destRow.accepted_at ?? null,
    feed: feedLines((recent ?? []) as FeedEvent[], now, city || destination.school),
    money,
  };
}

// the city key the shared picks are filed under: "toronto, canada"
export const cityKeyOf = (city: string | null | undefined, country: string | null | undefined) => (city ? `${city}, ${country ?? ""}`.toLowerCase().replace(/,\s*$/, "").trim() : null);
