"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, CarFront, Check, ExternalLink, PlaneTakeoff, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { TripBooking, TripOption } from "@/lib/move-types";

// travel on the Move page (redesign, 4 dec 2026): the route in one line, the fare trend the agents watch, and the
// flights they found, each with its own Book: the applicant chooses there, for that flight (founder, 4 dec 2026),
// (a) booking it on the provider's own site, or (b) a payment link from Jinko, paid on Jinko's page with their own
// card. card details never reach Ivyward; a passport number given for (b) goes to the provider in that request and
// is never stored

type Settings = { home: string | null; dest: string | null; arriveBy: string | null; mode: "links" | "pay_link" | null };
type Traveller = { name: string; dob: string; email: string; phone: string; nationality: string; passport_expiry: string; gender: string };

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Couldn't save that");
  return json;
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " local time" : "");
const money = (n: number | null, c: string | null) => (n == null ? "" : (c ?? "USD").toUpperCase() === "USD" ? `$${Math.round(n).toLocaleString("en-US")}` : `${c} ${Math.round(n).toLocaleString("en-US")}`);
const minutes = (detail: string | null) => {
  const m = /(\d+)\s*h(?:\s*(\d+)\s*m)?/i.exec(detail ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null;
};

// the daily lowest fare as a small line, today's point marked
function Trend({ watch }: { watch: { day: string; low: number }[] }) {
  if (watch.length < 2) return null;
  const xs = watch.slice(-14);
  const lo = Math.min(...xs.map((w) => w.low));
  const hi = Math.max(...xs.map((w) => w.low));
  const y = (v: number) => (hi === lo ? 14 : 4 + ((hi - v) / (hi - lo)) * 20);
  const pts = xs.map((w, i) => `${4 + (i * 88) / (xs.length - 1)},${y(w.low).toFixed(1)}`);
  const last = pts.at(-1)!.split(",");
  return (
    <svg viewBox="0 0 96 28" className="h-7 w-24 shrink-0 text-foreground" role="img" aria-label={`Lowest fare each day: ${xs.map((w) => `${dateLabel(w.day)} ${Math.round(w.low)}`).join(", ")}`}>
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" className="fill-go" />
    </svg>
  );
}

export function Travel({
  settings,
  flights,
  stays,
  cars,
  booking,
  watch,
  live,
  traveller,
  pickup,
  housing,
  carCountry,
  changeable,
  word,
}: {
  settings: Settings;
  flights: TripOption[];
  stays: TripOption[];
  cars: TripOption[];
  booking: TripBooking | null;
  watch: { day: string; low: number; currency: string }[];
  live: boolean;
  traveller: Traveller;
  pickup: { kind: "offered" | "none" | null; note: string | null; url: string | null };
  housing: { deadline: string | null; url: string | null };
  carCountry: boolean;
  changeable: boolean;
  word: "visa" | "permit";
}) {
  const router = useRouter();
  const [s, setS] = useState({ home: settings.home ?? "", dest: settings.dest ?? "", arriveBy: settings.arriveBy ?? "" });
  const [editing, setEditing] = useState(!settings.home);
  const [busy, setBusy] = useState<string | null>(null);
  const [bookFor, setBookFor] = useState<string | null>(null);
  const [choice, setChoice] = useState<"links" | "pay_link" | null>(settings.mode);
  const [t, setT] = useState({ ...traveller, passport: "", consent: false });
  const priced = (xs: TripOption[]) => xs.filter((o) => o.source !== "links");
  const links = (xs: TripOption[]) => xs.filter((o) => o.source === "links");
  const payable = (o: TripOption) => !!o.offer_ref && o.source === "monid:jinko" && live;

  async function run(key: string, body: Record<string, unknown>, ok: string | null): Promise<boolean> {
    setBusy(key);
    try {
      await post(body);
      if (ok) toast.success(ok);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save that");
      return false;
    } finally {
      setBusy(null);
    }
  }
  // the choice is theirs each time; the last one is remembered as the starting point for the next
  const choose = (k: "links" | "pay_link") => {
    setChoice(k);
    if (k !== settings.mode) post({ action: "settings", booking_mode: k }).catch(() => {});
  };

  const fl = priced(flights);
  const cheapest = fl.filter((o) => o.price != null).sort((a, b) => Number(a.price) - Number(b.price))[0]?.id;
  const fastest = fl.length > 1 ? fl.filter((o) => minutes(o.detail) != null).sort((a, b) => minutes(a.detail)! - minutes(b.detail)!)[0]?.id : undefined;
  const search = links(flights);
  const low = watch.at(-1);
  const earlier = watch.length > 1 ? Math.min(...watch.slice(0, -1).map((w) => w.low)) : null;
  const lowWhen = low ? (low.day === new Date().toISOString().slice(0, 10) ? "today" : `on ${dateLabel(low.day)}`) : "";

  const small = (xs: TripOption[], Icon: typeof BedDouble) =>
    priced(xs).length > 0 && (
      <ul className="divide-y divide-line/70 text-[13.5px]">
        {priced(xs).map((o) => (
          <li key={o.id} className="flex items-start gap-2.5 py-2">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1">
              {o.url ? (
                <a href={o.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                  {o.title}
                </a>
              ) : (
                <span className="font-medium">{o.title}</span>
              )}
              {o.detail && <span className="block text-[12.5px] text-muted">{o.detail}</span>}
            </span>
            {o.price != null && <span className="shrink-0 font-serif tabular">{money(o.price, o.currency)}</span>}
          </li>
        ))}
      </ul>
    );

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-labelledby="flight-h" className="min-w-0 flex-[999_1_480px] space-y-3" id="flights">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="flight-h" className="font-serif text-[26px] leading-tight">
            Your flight
          </h2>
          {settings.home && !editing && (
            <p className="flex flex-wrap items-center gap-2 text-[14px] text-neutral-700 dark:text-neutral-300">
              <span>
                {settings.home} to {settings.dest ?? "your city"}
                {settings.arriveBy ? `, landing by ${dateLabel(settings.arriveBy)}` : ""}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Change
              </Button>
            </p>
          )}
        </div>

        {editing && (
          <form
            className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              run("settings", { action: "settings", ...(s.home ? { home_airport: s.home } : {}), ...(s.dest ? { dest_airport: s.dest } : {}), arrive_by: s.arriveBy || null }, "Saved. Your agents are searching again.").then((ok) => ok && setEditing(false));
            }}
          >
            <Field label="Flying from" hint="Airport code, like LOS">
              <Input value={s.home} maxLength={3} onChange={(e) => setS({ ...s, home: e.target.value.toUpperCase() })} placeholder="LOS" />
            </Field>
            <Field label="Landing at" hint="Like YYZ">
              <Input value={s.dest} maxLength={3} onChange={(e) => setS({ ...s, dest: e.target.value.toUpperCase() })} placeholder="YYZ" />
            </Field>
            <Field label="Land by">
              <Input type="date" value={s.arriveBy} onChange={(e) => setS({ ...s, arriveBy: e.target.value })} />
            </Field>
            <div className="flex items-end gap-2">
              <Button className="flex-1" disabled={busy === "settings"}>
                {busy === "settings" ? "Saving…" : "Save and search"}
              </Button>
              {settings.home && (
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        )}

        {low && (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <Trend watch={watch} />
            <p className="min-w-[200px] flex-1 text-[14px]">
              <span className="block font-semibold">
                Lowest {lowWhen} {money(low.low, low.currency)}
                {earlier != null ? (low.low <= earlier ? ", the lowest this week" : `, ${money(earlier, low.currency)} earlier this week`) : ""}
              </span>
              <span className="text-[13px] text-muted">Your agents check fares every morning and tell you when one drops.</span>
            </p>
          </div>
        )}
        {!live && <p className="text-[13px] text-muted">Live fares are being switched on. Until then your agents fill in your trip on the big booking sites, so one tap shows today&apos;s prices.</p>}

        {fl.length > 0 ? (
          <ul className="space-y-3">
            {fl.map((o) => {
              const open = bookFor === o.id;
              const site = o.url ?? search[0]?.url ?? null;
              return (
                <li key={o.id} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
                  <div className="flex flex-wrap items-start gap-3">
                    <PlaneTakeoff className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-[200px] flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold">{o.title}</span>
                        {o.id === cheapest && fl.length > 1 && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[12px] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">Cheapest</span>}
                        {o.id === fastest && o.id !== cheapest && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[12px] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">Fastest</span>}
                      </span>
                      <span className="block text-[13px] text-muted">{[o.detail, o.starts_at ? `leaves ${when(o.starts_at)}` : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-serif text-[24px] tabular">{money(o.price, o.currency)}</span>
                      {o.chosen_at ? (
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-go">
                          <Check className="size-4" aria-hidden /> Booked
                        </span>
                      ) : (
                        <Button className="h-11" variant={open ? "secondary" : "primary"} onClick={() => setBookFor(open ? null : o.id)} aria-expanded={open}>
                          {open ? "Close" : "Book"}
                        </Button>
                      )}
                    </span>
                  </div>

                  {open && (
                    <fieldset className="mt-4 space-y-3 rounded-xl border border-line p-4">
                      <legend className="px-1 text-[14px] font-semibold">How do you want to book it?</legend>
                      <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-relaxed">
                        <input type="radio" name={`book-${o.id}`} checked={choice === "links"} onChange={() => choose("links")} className="mt-1 size-4" />
                        <span>
                          <span className="font-semibold">Book it yourself</span> on the airline&apos;s or booking site&apos;s own page. You pay them directly.
                        </span>
                      </label>
                      <label className={`flex items-start gap-3 text-[14px] leading-relaxed ${payable(o) ? "cursor-pointer" : "opacity-60"}`}>
                        <input type="radio" name={`book-${o.id}`} checked={choice === "pay_link"} disabled={!payable(o)} onChange={() => choose("pay_link")} className="mt-1 size-4" />
                        <span>
                          <span className="font-semibold">Get a payment link.</span> Your agents hold the fare at Jinko, a travel provider, and you pay on Jinko&apos;s page with your card. Your name, date of birth and contact details go to Jinko for this booking.
                          {!payable(o) && <span className="block text-[12.5px] text-muted">Payment links work for fares your agents found live; this one isn&apos;t one.</span>}
                        </span>
                      </label>

                      {choice === "links" && (
                        <div className="flex flex-wrap items-center gap-2">
                          {site && (
                            <a href={site} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "h-11")}>
                              {o.url ? "Open the booking page" : "Search with your trip filled in"} <ExternalLink className="size-3.5" aria-hidden />
                            </a>
                          )}
                          <Button variant="ghost" className="h-11" disabled={busy === o.id} onClick={() => run(o.id, { action: "booked", optionId: o.id }, "Ticked off your plan")}>
                            <Check className="size-4" aria-hidden /> I booked it
                          </Button>
                        </div>
                      )}

                      {choice === "pay_link" && payable(o) && (
                        <form
                          className="space-y-3"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const { consent, ...rest } = t;
                            run("book", { action: "book", optionIds: [o.id], consent: consent || undefined, travellers: Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) }, "Holding your fare. The payment link arrives in a minute or two.").then((ok) => ok && setBookFor(null));
                          }}
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Field label="Full name, exactly as on your passport">
                              <Input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} required />
                            </Field>
                            <Field label="Date of birth">
                              <Input type="date" value={t.dob} onChange={(e) => setT({ ...t, dob: e.target.value })} required />
                            </Field>
                            <Field label="Email">
                              <Input type="email" value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} required />
                            </Field>
                            <Field label="Phone">
                              <Input value={t.phone} onChange={(e) => setT({ ...t, phone: e.target.value })} />
                            </Field>
                            <Field label="Nationality">
                              <Input value={t.nationality} onChange={(e) => setT({ ...t, nationality: e.target.value })} />
                            </Field>
                            <Field label="Passport number" hint="Only if the airline asks. Sent to Jinko for this booking and never saved by Ivyward">
                              <Input value={t.passport} onChange={(e) => setT({ ...t, passport: e.target.value })} autoComplete="off" />
                            </Field>
                          </div>
                          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed">
                            <input type="checkbox" checked={t.consent} onChange={(e) => setT({ ...t, consent: e.target.checked })} className="mt-0.5 size-4" />
                            <span>Send these details to Jinko (through Monid, Ivyward&apos;s travel data service) to hold this fare. I&apos;ll pay Jinko directly on its own page.</span>
                          </label>
                          <Button className="h-11" disabled={busy === "book" || !t.consent}>
                            {busy === "book" ? "Holding it…" : "Send me the payment link"}
                          </Button>
                        </form>
                      )}
                      <p className="text-[12.5px] text-muted">
                        Ivyward never sees your card.
                        {changeable ? ` Choose a fare you can change: your ${word} may come late, and you can move the date.` : ""}
                      </p>
                    </fieldset>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-2xl border border-line bg-surface p-4 text-[14px] text-muted shadow-card">{settings.home ? "Your agents are searching. Fares appear here and you hear when one drops." : "Add where you're flying from and your agents start searching."}</p>
        )}
        {search.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">{fl.length ? "Or search yourself:" : "Search with your trip filled in:"}</span>
            {search.map((o) => (
              <a key={o.id} href={o.url ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 font-medium hover:bg-neutral-50 dark:hover:bg-neutral-900">
                {o.title.replace(/^Search on /, "")} <ExternalLink className="size-3" aria-hidden />
              </a>
            ))}
          </p>
        )}

        {booking && (
          <div className={`rounded-2xl border p-4 text-[14px] ${booking.status === "awaiting_payment" ? "border-signal/40" : booking.status === "failed" ? "border-stop/30" : "border-go/30"}`}>
            {booking.status === "building" && <p>Your agents are holding the fare at Jinko. The payment link arrives here and by email in a minute or two.</p>}
            {booking.status === "awaiting_payment" && (
              <p className="flex flex-wrap items-center gap-3">
                <span>Your fare is held{booking.price ? ` at ${money(booking.price, booking.currency)}` : ""}. Pay on Jinko&apos;s page to book it.</span>
                {booking.pay_url && (
                  <a href={booking.pay_url} target="_blank" rel="noreferrer" className={buttonClass("signal", "md", "h-11")}>
                    Pay on Jinko <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </p>
            )}
            {(booking.status === "paid" || booking.status === "booked") && <p className="text-go">Booked. {booking.note}</p>}
            {booking.status === "failed" && <p>We couldn&apos;t make a payment link: {booking.note} You can still book it yourself.</p>}
          </div>
        )}
      </section>

      <div className="min-w-0 flex-[1_1_300px] space-y-3">
        <section aria-labelledby="stay-h" className="space-y-2 rounded-2xl border border-line bg-surface p-4 shadow-card" id="housing">
          <h3 id="stay-h" className="text-[16px] font-semibold">
            Where you&apos;ll live
          </h3>
          {housing.deadline && (
            <p className="text-[14px]">
              <span className="font-semibold">School housing:</span> applications close <span className="font-semibold">{dateLabel(housing.deadline)}</span>.
            </p>
          )}
          {small(stays, BedDouble) || <p className="text-[14px] text-muted">First nights near campus: your agents are looking, and options appear here.</p>}
          {housing.url && (
            <a href={housing.url} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "h-11")}>
              Open the housing page <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </section>
        {pickup.kind && (
          <section aria-labelledby="pickup-h" className="space-y-2 rounded-2xl border border-line bg-surface p-4 shadow-card">
            <h3 id="pickup-h" className="text-[16px] font-semibold">
              Airport pickup
            </h3>
            <p className="text-[14px] text-neutral-700 dark:text-neutral-300">
              {pickup.kind === "offered" ? "Your school meets new students at the airport. " : "Your school doesn't run an airport pickup; your city guide says how to get to campus. "}
              {pickup.note}
            </p>
            {pickup.url && (
              <a href={pickup.url} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "h-11")}>
                {pickup.kind === "offered" ? "Sign up" : "Details"} <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </section>
        )}
        <section aria-labelledby="car-h" className="space-y-2 rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="car-h" className="text-[16px] font-semibold">
              A car
            </h3>
            <Button size="sm" variant="secondary" disabled={busy === "car"} onClick={() => run("car", { action: "search", kinds: ["car"] }, "Searching for rental cars")}>
              <RefreshCw className="size-3.5" aria-hidden /> Compare rentals
            </Button>
          </div>
          <p className="text-[13px] text-muted">{carCountry ? "Outside the big cities a car can help. " : "Most students there get around without one. "}Drivers under 25 often pay extra and need a licence valid there.</p>
          {small(cars, CarFront)}
        </section>
      </div>
    </div>
  );
}
