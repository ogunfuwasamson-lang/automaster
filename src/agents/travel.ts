import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { loadMove } from "@/lib/move-data";
import { dayLabel, shift } from "@/lib/move-plan";
import { moveOn } from "@/lib/move-switches";
import { monidReady } from "@/lib/monid";
import { callTool } from "@/lib/monid-agent";
import { carLinks, flightLinks, plusDays, stayLinks, wallClock } from "@/lib/travel-links";
import type { TripOption } from "@/lib/move-types";

// travel for an admitted applicant: flights that land a few days before orientation, somewhere to stay the first
// nights near campus, a car only when they ask. live prices come through Monid (lib/monid-agent) once the founder's
// key is set; until then, and always alongside, search links with the trip filled in (lib/travel-links). booking is
// the applicant's choice each time (founder, 4 dec 2026): (a) on the provider's own site from those links, or (b)
// a trip built at Jinko and paid on Jinko's own page with their card. card details never reach Ivyward, and passport
// numbers are passed through to the provider without being stored.

const Flights = z.object({
  offers: z.array(z.object({ airline: z.string(), price: z.number(), currency: z.string(), depart_at: z.string(), arrive_at: z.string(), stops: z.number(), duration: z.string(), baggage: z.string(), offer_id: z.string(), url: z.string(),
    // the airports between, in order. [] when it's direct or the results don't name them
    via: z.array(z.object({ city: z.string(), code: z.string(), arrive_at: z.string(), depart_at: z.string() })),
    // what the fare rules say it costs, in the same currency. "" when the results don't say, "0" when it's free
    change_fee: z.string(), cancel_fee: z.string() })),
});
const Stays = z.object({
  stays: z.array(z.object({ name: z.string(), price_total: z.number(), price_night: z.number(), currency: z.string(), area: z.string(), rating: z.string(), offer_id: z.string(), url: z.string() })),
});
const Cars = z.object({ cars: z.array(z.object({ name: z.string(), company: z.string(), price_total: z.number(), currency: z.string(), offer_id: z.string(), url: z.string() })) });
const Trip = z.object({ trip_id: z.string(), status: z.string(), price: z.number(), currency: z.string(), missing: z.array(z.string()) });
const Pay = z.object({ pay_url: z.string(), price: z.number(), currency: z.string(), expires_at: z.string() });
const Status = z.object({ status: z.enum(["awaiting_payment", "paid", "booked", "cancelled", "failed", "unknown"]), booking_reference: z.string() });

const ISO = (s: string) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null);
const http = (u: string) => (/^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : null);
// a fee the fare rules name: 0 is free, null is not known
const fee = (s: string) => (/\d/.test(s) ? Math.round(Number(s.replace(/[^\d.]/g, ""))) : null);
const money = (n: number, c: string) => `${c || "USD"} ${Math.round(n).toLocaleString("en-US")}`;

type Search = { userId: string; jobId: string; appId: string; home: string; dest: string; depart: string; arrive: string; city: string; school: string };

// the latest options replace the last search of the same kind (older rows stay for the record)
async function save(userId: string, appId: string, rows: Omit<TripOption, "id" | "chosen_at" | "created_at">[]) {
  if (!rows.length) return;
  const at = new Date().toISOString();
  await admin().from("trip_options").insert(rows.map((r) => ({ ...r, user_id: userId, application_id: appId, created_at: at })));
}

async function searchFlights(s: Search, live: boolean): Promise<{ low: { price: number; currency: string } | null; n: number }> {
  const links = flightLinks({ from: s.home, to: s.dest, date: s.depart });
  const rows: Omit<TripOption, "id" | "chosen_at" | "created_at">[] = [];
  let low: { price: number; currency: string } | null = null;
  if (live) {
    const request = `one-way flight for 1 adult in economy from ${s.home} to ${s.dest}, departing ${s.depart} (arriving by ${s.arrive}), prices in USD`;
    const read = { schema: Flights, promptVersion: "flights-read-v2", instruction: "list up to 8 flight offers, cheapest first: airline(s), total price and currency, departure and arrival as ISO date-times, number of stops, total duration, checked baggage included, the provider's offer id (exactly as given) and a booking link if the data has one. name each airport between with its local arrival and departure times when the results give them. change_fee and cancel_fee only from the fare rules shown, left empty when they are not there" };
    // Jinko gives bookable offers (option b); Google Flights through SerpApi is the fallback, for prices and links only
    let provider = "jinko";
    let r = await callTool({ userId: s.userId, agent: "travel", jobId: s.jobId, provider: "jinko", endpoint: "/flights/search", request, ttlHours: 6, read }).catch(() => null);
    if (!r?.data.offers.length) {
      provider = "serpapi";
      r = await callTool({ userId: s.userId, agent: "travel", jobId: s.jobId, provider: "serpapi", endpoint: "/google/flights", request, ttlHours: 6, read }).catch(() => null);
    }
    const offers = (r?.data.offers ?? []).filter((o) => o.price > 0).sort((a, b) => a.price - b.price).slice(0, 6);
    for (const o of offers)
      rows.push({ kind: "flight", source: `monid:${provider}`, title: `${o.airline || "Flight"}: ${s.home} to ${s.dest}`, detail: [o.stops === 0 ? "direct" : `${o.stops} stop${o.stops === 1 ? "" : "s"}`, o.duration, o.baggage].filter(Boolean).join(" · "), price: o.price, currency: o.currency || "USD", starts_at: wallClock(o.depart_at), ends_at: wallClock(o.arrive_at), url: http(o.url), offer_ref: provider === "jinko" ? o.offer_id || null : null, raw: { via: o.via.filter((v) => v.city || v.code).slice(0, 4).map((v) => ({ ...v, arrive_at: wallClock(v.arrive_at) ?? "", depart_at: wallClock(v.depart_at) ?? "" })), takes: o.duration || null, bags: o.baggage || null, change: fee(o.change_fee), cancel: fee(o.cancel_fee) } });
    if (offers[0]) low = { price: offers[0].price, currency: offers[0].currency || "USD" };
  }
  for (const l of links) rows.push({ kind: "flight", source: "links", title: `Search on ${l.label}`, detail: `${s.home} to ${s.dest}, ${dayLabel(s.depart)}`, price: null, currency: null, starts_at: null, ends_at: null, url: l.url, offer_ref: null });
  await save(s.userId, s.appId, rows);
  if (low) {
    const today = new Date().toISOString().slice(0, 10);
    await admin().from("price_watch").upsert({ application_id: s.appId, user_id: s.userId, day: today, low: low.price, currency: low.currency }, { onConflict: "application_id,day" });
  }
  return { low, n: rows.filter((r) => r.source !== "links").length };
}

async function searchStays(s: Search, live: boolean) {
  const checkout = plusDays(s.arrive, 4);
  const rows: Omit<TripOption, "id" | "chosen_at" | "created_at">[] = [];
  if (live) {
    const hotels = await callTool({ userId: s.userId, agent: "travel", jobId: s.jobId, provider: "jinko", endpoint: "/hotels/search", request: `hotels near ${s.school}, ${s.city}, check in ${s.arrive}, check out ${checkout}, 1 adult, 1 room, prices in USD, cheapest well-rated first`, ttlHours: 12, read: { schema: Stays, promptVersion: "stays-read-v1", instruction: "list up to 6 places to stay: name, total price for the stay and per night with currency, the area or distance from the school, the rating as given, the provider's offer or hotel id, and a link if the data has one." } }).catch(() => null);
    for (const h of (hotels?.data.stays ?? []).filter((x) => x.price_total > 0 || x.price_night > 0).slice(0, 5))
      rows.push({ kind: "stay", source: "monid:jinko", title: h.name, detail: [h.area, h.rating ? `rated ${h.rating}` : "", h.price_night ? `${money(h.price_night, h.currency)} a night` : ""].filter(Boolean).join(" · "), price: h.price_total || h.price_night * 4, currency: h.currency || "USD", starts_at: ISO(s.arrive), ends_at: ISO(checkout), url: http(h.url), offer_ref: h.offer_id || null });
    const rentals = await callTool({ userId: s.userId, agent: "travel", jobId: s.jobId, provider: "serpapi", endpoint: "/airbnb/search", request: `places to stay in ${s.city} near ${s.school}, ${s.arrive} to ${plusDays(s.arrive, 7)}, 1 guest, prices in USD`, ttlHours: 12, read: { schema: Stays, promptVersion: "rentals-read-v1", instruction: "list up to 4 stays: name, total price and per night with currency, the area, rating, the listing id, and its link." } }).catch(() => null);
    for (const h of (rentals?.data.stays ?? []).filter((x) => x.price_total > 0 || x.price_night > 0).slice(0, 4))
      rows.push({ kind: "rental", source: "monid:serpapi", title: h.name, detail: [h.area, h.rating ? `rated ${h.rating}` : "", h.price_night ? `${money(h.price_night, h.currency)} a night` : ""].filter(Boolean).join(" · "), price: h.price_total || h.price_night * 7, currency: h.currency || "USD", starts_at: ISO(s.arrive), ends_at: ISO(plusDays(s.arrive, 7)), url: http(h.url), offer_ref: null });
  }
  for (const l of stayLinks({ city: s.city, near: s.school, checkin: s.arrive, checkout })) rows.push({ kind: "stay", source: "links", title: `Search on ${l.label}`, detail: `${dayLabel(s.arrive)} to ${dayLabel(checkout)}, near ${s.school}`, price: null, currency: null, starts_at: null, ends_at: null, url: l.url, offer_ref: null });
  await save(s.userId, s.appId, rows);
  return rows.filter((r) => r.source !== "links").length;
}

async function searchCars(s: Search, live: boolean) {
  const until = plusDays(s.arrive, 7);
  const rows: Omit<TripOption, "id" | "chosen_at" | "created_at">[] = [];
  if (live) {
    const cars = await callTool({ userId: s.userId, agent: "travel", jobId: s.jobId, provider: "jinko", endpoint: "/cars/search", request: `rental car at ${s.dest} airport, pick up ${s.arrive}, drop off ${until}, prices in USD`, ttlHours: 12, read: { schema: Cars, promptVersion: "cars-read-v1", instruction: "list up to 5 cars: model or class, rental company, total price with currency, the provider's offer id and a link if the data has one." } }).catch(() => null);
    for (const c of (cars?.data.cars ?? []).filter((x) => x.price_total > 0).slice(0, 5))
      rows.push({ kind: "car", source: "monid:jinko", title: `${c.name}${c.company ? `, ${c.company}` : ""}`, detail: `${dayLabel(s.arrive)} to ${dayLabel(until)} · rental firms often charge drivers under 25 extra`, price: c.price_total, currency: c.currency || "USD", starts_at: ISO(s.arrive), ends_at: ISO(until), url: http(c.url), offer_ref: c.offer_id || null });
  }
  for (const l of carLinks({ airport: s.dest, from: s.arrive, to: until })) rows.push({ kind: "car", source: "links", title: `Search on ${l.label}`, detail: `${s.dest}, ${dayLabel(s.arrive)} to ${dayLabel(until)}`, price: null, currency: null, starts_at: null, ends_at: null, url: l.url, offer_ref: null });
  await save(s.userId, s.appId, rows);
}

async function setup(userId: string, jobId: string): Promise<{ s: Search; firstSearch: boolean } | { skip: string }> {
  const m = await loadMove(userId);
  const d = m.destination;
  if (!d || d.status !== "accepted" || !m.plan) return { skip: "no accepted offer" };
  const home = m.settings?.home_airport;
  const dest = m.settings?.dest_airport;
  const arrive = m.plan.arriveBy;
  if (!home || !dest) return { skip: "airports not set" };
  if (!arrive) return { skip: "arrival date not known yet" };
  if (arrive < new Date().toISOString().slice(0, 10)) return { skip: "arrival date passed" };
  return { s: { userId, jobId, appId: d.id, home, dest, depart: shift(arrive, -1)!, arrive, city: m.settings?.city || d.city || d.school, school: d.school }, firstSearch: !m.trips.flights.length };
}

// option (b): the trip built at Jinko from the offers they chose, and Jinko's own page to pay on. called from the
// booking form's request (api/move), so the traveller's details pass straight through and are never queued, logged
// or stored
export async function buildTrip(userId: string, bookingId: string, travellers: Record<string, string>, jobId?: string): Promise<Record<string, unknown>> {
  if (!(await moveOn("travel"))) return { skipped: "switched off" };
  const db = admin();
  const { data: b } = await db.from("trip_bookings").select("id, application_id, items, status").eq("id", bookingId).eq("user_id", userId).maybeSingle();
  if (!b || b.status !== "building") return { skipped: "not waiting to be built" };
  const fail = async (note: string) => {
    await db.from("trip_bookings").update({ status: "failed", note, updated_at: new Date().toISOString() }).eq("id", b.id);
    await notify({ userId: userId, key: `trip-failed:${b.id}`, kind: "setup", title: "We couldn't make a payment link for that trip", body: `${note} You can still book it yourself from the search links on your plan.`, href: "/move#travel", actionLabel: "Book it yourself" }).catch(() => {});
    return { failed: note };
  };
  if (!monidReady()) return fail("Payment links aren't switched on yet.");
  const items = (b.items as { kind: string; offer_ref: string; title: string }[]) ?? [];
  if (!items.length) return fail("No offer was chosen.");
  const t = travellers;
  // the traveller's details go to the provider in this request only: never logged or stored (sensitive)
  const traveller = ["full legal name as on the passport: " + (t.name ?? ""), t.dob ? `date of birth ${t.dob}` : "", t.gender ? `gender ${t.gender}` : "", t.nationality ? `nationality ${t.nationality}` : "", t.passport ? `passport number ${t.passport}` : "", t.passport_expiry ? `passport expiry ${t.passport_expiry}` : "", t.email ? `email ${t.email}` : "", t.phone ? `phone ${t.phone}` : ""].filter(Boolean).join("; ");
  const saved = await callTool({ userId: userId, agent: "travel", jobId, provider: "jinko", endpoint: "/trips/save", sensitive: true, ttlHours: 0, request: `create a trip with these offers: ${items.map((i) => `${i.kind} offer ${i.offer_ref}`).join(", ")}. one traveller: ${traveller}.`, read: { schema: Trip, promptVersion: "trip-save-read-v1", instruction: "the trip's id, its status, the total price and currency, and any traveller detail the provider says is missing (names of the fields only)." } }).catch((e) => ({ error: String(e) }));
  if ("error" in saved) return fail("The travel provider didn't accept the trip.");
  if (!saved.data.trip_id) return fail(saved.data.missing.length ? `The provider needs: ${saved.data.missing.join(", ")}.` : "The provider didn't return a trip.");
  const pay = await callTool({ userId: userId, agent: "travel", jobId, provider: "jinko", endpoint: "/trips/checkout", sensitive: true, ttlHours: 0, request: `confirm the price of trip ${saved.data.trip_id} and create its payment link`, read: { schema: Pay, promptVersion: "trip-pay-read-v1", instruction: "the hosted payment link exactly as given, the total price and currency, and when the link expires (ISO), if stated." } }).catch((e) => ({ error: String(e) }));
  if ("error" in pay || !http(pay.data.pay_url)) return fail("The provider couldn't confirm the price right now.");
  await db.from("trip_bookings").update({ trip_ref: saved.data.trip_id, pay_url: pay.data.pay_url, status: "awaiting_payment", price: pay.data.price || saved.data.price || null, currency: pay.data.currency || saved.data.currency || null, updated_at: new Date().toISOString() }).eq("id", b.id);
  await logEvent({ userId: userId, actor: "agent:travel", action: "travel.pay_link", capability: "travel.book", applicationId: b.application_id, context: { items: items.length, provider: "jinko" } });
  await notify({ userId: userId, key: `trip-pay:${b.id}`, kind: "setup", urgent: true, title: `Pay for your trip on Jinko's page${pay.data.price ? `: ${money(pay.data.price, pay.data.currency)}` : ""}`, body: `Your agents held the price${pay.data.expires_at ? ` until ${new Date(pay.data.expires_at).toUTCString().slice(0, 22)}` : ""}. You pay Jinko directly with your card; Ivyward never sees it. Fares can change if you wait.`, href: pay.data.pay_url, actionLabel: "Pay on Jinko", email: true }).catch(() => {});
  return { pay: true };
}

export const travel: Record<string, Handler> = {
  "travel.search": async (job) => {
    if (!(await moveOn("travel"))) return { skipped: "switched off" };
    const st = await setup(job.user_id, job.id);
    if ("skip" in st) return { skipped: st.skip };
    const { s, firstSearch } = st;
    const kinds = ((job.payload as { kinds?: string[] }).kinds ?? ["flight", "stay"]).filter((k) => ["flight", "stay", "car"].includes(k));
    const live = monidReady();
    await logEvent({ userId: s.userId, actor: "agent:travel", action: "travel.searching", applicationId: s.appId, context: { kinds, live } });
    const out: Record<string, unknown> = { live };
    if (kinds.includes("flight")) out.flights = await searchFlights(s, live);
    if (kinds.includes("stay")) out.stays = await searchStays(s, live);
    if (kinds.includes("car")) await searchCars(s, live);
    const low = (out.flights as { low: { price: number; currency: string } | null } | undefined)?.low;
    if (firstSearch && kinds.includes("flight"))
      await notify({ userId: s.userId, key: `trip-options:${s.appId}`, kind: "info", title: low ? `Flights to ${s.city} from ${money(low.price, low.currency)}` : `Your flight searches to ${s.city} are ready`, body: low ? `Landing by ${dayLabel(s.arrive)}. Your agents check fares every day and tell you when one drops. Book it yourself, or ask for a payment link.` : `Landing by ${dayLabel(s.arrive)}, filled in on Google Flights, Skyscanner and Kayak. Book on the site you prefer.`, href: "/move#travel", actionLabel: "See your options", email: true }).catch(() => {});
    await logEvent({ userId: s.userId, actor: "agent:travel", action: "travel.found", applicationId: s.appId, context: { ...out, low: low ?? null } });
    return out;
  },

  // once a day until the flight is booked: a fresh search, and word when the fare drops for real
  "travel.watch": async (job) => {
    if (!(await moveOn("travel")) || !monidReady()) return { skipped: "no live prices" };
    const st = await setup(job.user_id, job.id);
    if ("skip" in st) return { skipped: st.skip };
    const { s } = st;
    const db = admin();
    const { data: before } = await db.from("price_watch").select("low, day").eq("application_id", s.appId).lt("day", new Date().toISOString().slice(0, 10)).order("day", { ascending: false }).limit(7);
    const r = await searchFlights(s, true);
    if (!r.low || !before?.length) return { low: r.low?.price ?? null };
    const best = Math.min(...before.map((b) => Number(b.low)));
    // a real drop: at least $30 and 5% under the best of the last week
    if (r.low.price <= best - Math.max(30, best * 0.05)) {
      await logEvent({ userId: s.userId, actor: "agent:travel", action: "travel.price_drop", applicationId: s.appId, context: { was: best, now: r.low.price } });
      await notify({ userId: s.userId, key: `fare-drop:${s.appId}:${new Date().toISOString().slice(0, 10)}`, kind: "info", urgent: true, title: `Your flight to ${s.city} dropped to ${money(r.low.price, r.low.currency)}`, body: `Down from ${money(best, r.low.currency)} this week. Fares change fast: book it yourself, or ask for a payment link.`, href: "/move#travel", actionLabel: "See the fare", email: true }).catch(() => {});
    }
    return { low: r.low.price, best };
  },

  // has a payment-link trip been paid and booked? (the daily pass asks while it's waiting)
  "travel.status": async (job) => {
    if (!monidReady()) return { skipped: "no live prices" };
    const p = job.payload as { bookingId?: string };
    const db = admin();
    const { data: b } = await db.from("trip_bookings").select("id, application_id, trip_ref, status, items").eq("id", p.bookingId ?? "").eq("user_id", job.user_id).maybeSingle();
    if (!b?.trip_ref || b.status !== "awaiting_payment") return { skipped: "nothing to check" };
    const r = await callTool({ userId: job.user_id, agent: "travel", jobId: job.id, provider: "jinko", endpoint: "/trips/get", sensitive: true, ttlHours: 0, request: `the current state of trip ${b.trip_ref}`, read: { schema: Status, promptVersion: "trip-status-read-v1", instruction: "the trip's state: awaiting_payment, paid, booked (tickets issued or confirmed), cancelled, failed, or unknown; and the booking reference if given." } });
    const s = r.data.status;
    if (s === "unknown" || s === "awaiting_payment") return { status: s };
    await db.from("trip_bookings").update({ status: s === "paid" ? "paid" : s === "booked" ? "booked" : s, note: r.data.booking_reference ? `Reference ${r.data.booking_reference}` : null, updated_at: new Date().toISOString() }).eq("id", b.id);
    if (s === "paid" || s === "booked") {
      const flight = ((b.items as { kind: string; title: string; starts_at?: string | null }[]) ?? []).find((i) => i.kind === "flight");
      await logEvent({ userId: job.user_id, actor: "agent:travel", action: "journey.step", applicationId: b.application_id, context: { key: `${b.application_id}:travel.flight`, done: true, auto: true } });
      // on their calendar (lib/calendar-sync reads follow-ups); a second check finds it already there (unique index)
      if (flight?.starts_at) await db.from("followups").insert({ user_id: job.user_id, application_id: b.application_id, kind: "event", title: flight.title, why: r.data.booking_reference ? `Booking reference ${r.data.booking_reference}` : "Your flight", event_start: flight.starts_at, status: "done" }).then(() => undefined, () => undefined);
      await notify({ userId: job.user_id, key: `trip-booked:${b.id}`, kind: "info", title: "Your flight is booked", body: `${r.data.booking_reference ? `Reference ${r.data.booking_reference}. ` : ""}It's on your plan${flight?.starts_at ? " and your calendar" : ""}. Next: your first nights near campus.`, href: "/move#travel", actionLabel: "See your plan", email: true }).catch(() => {});
    }
    return { status: s };
  },
};
