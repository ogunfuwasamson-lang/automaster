// search links with the trip already filled in: what the applicant books on themselves (option a), and what the
// travel agent offers before live prices are switched on (no Monid key yet). each opens the provider's own search,
// so prices are current there and Ivyward never handles a payment. pure, so it's tested.

export type TripLink = { label: string; url: string };

const IATA = /^[A-Z]{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ok = (from: string, to: string, date: string) => IATA.test(from) && IATA.test(to) && DATE.test(date);

// a flight's times are the airports' own clocks: 13:40 in Lagos stays 13:40, whatever offset a provider adds. kept as if
// they were UTC, which is how the plan and the apps read them back
export function wallClock(s: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec((s ?? "").trim());
  return m && !Number.isNaN(Date.parse(`${m[1]}T${m[2]}:00Z`)) ? `${m[1]}T${m[2]}:00.000Z` : null;
}

export function flightLinks(o: { from: string; to: string; date: string; adults?: number }): TripLink[] {
  const from = o.from.toUpperCase();
  const to = o.to.toUpperCase();
  if (!ok(from, to, o.date)) return [];
  const adults = Math.max(1, Math.min(9, o.adults ?? 1));
  const yymmdd = o.date.slice(2).replace(/-/g, "");
  return [
    { label: "Google Flights", url: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${to} from ${from} on ${o.date} one way`)}` },
    { label: "Skyscanner", url: `https://www.skyscanner.net/transport/flights/${from.toLowerCase()}/${to.toLowerCase()}/${yymmdd}/?adultsv2=${adults}&cabinclass=economy` },
    { label: "Kayak", url: `https://www.kayak.com/flights/${from}-${to}/${o.date}?sort=price_a` },
  ];
}

export function stayLinks(o: { city: string; near?: string | null; checkin: string; checkout: string; adults?: number }): TripLink[] {
  if (!o.city.trim() || !DATE.test(o.checkin) || !DATE.test(o.checkout) || o.checkout <= o.checkin) return [];
  const adults = Math.max(1, Math.min(9, o.adults ?? 1));
  const where = o.near ? `${o.near}, ${o.city}` : o.city;
  return [
    { label: "Booking.com", url: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(where)}&checkin=${o.checkin}&checkout=${o.checkout}&group_adults=${adults}&no_rooms=1` },
    { label: "Airbnb", url: `https://www.airbnb.com/s/${encodeURIComponent(o.city)}/homes?checkin=${o.checkin}&checkout=${o.checkout}&adults=${adults}` },
  ];
}

export function carLinks(o: { airport: string; from: string; to: string }): TripLink[] {
  const a = o.airport.toUpperCase();
  if (!IATA.test(a) || !DATE.test(o.from) || !DATE.test(o.to) || o.to <= o.from) return [];
  return [{ label: "Kayak car rental", url: `https://www.kayak.com/cars/${a}/${o.from}/${o.to}` }];
}

export function eventLinks(o: { city: string; field?: string | null }): TripLink[] {
  if (!o.city.trim()) return [];
  const links = [{ label: "Events this week", url: `https://www.google.com/search?q=${encodeURIComponent(`events in ${o.city} this week`)}&ibp=htl;events` }];
  if (o.field?.trim()) links.push({ label: `${o.field} meetups and conferences`, url: `https://www.google.com/search?q=${encodeURIComponent(`${o.field} conference OR meetup ${o.city}`)}&ibp=htl;events` });
  return links;
}

// days from a date, for check-in and check-out
export const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
