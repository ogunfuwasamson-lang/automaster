"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { chipClass, Tag } from "@/components/ui/chip";
import { Field, Input } from "@/components/ui/field";
import { h2Class, Panel } from "@/components/ui/page";
import { softClass, ThingPic } from "@/components/ui/soft";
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
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "");
const money = (n: number | null, c: string | null) => (n == null ? "" : (c ?? "USD").toUpperCase() === "USD" ? `$${Math.round(n).toLocaleString("en-US")}` : `${c} ${Math.round(n).toLocaleString("en-US")}`);
const minutes = (detail: string | null) => {
  const m = /(\d+)\s*h(?:\s*(\d+)\s*m)?/i.exec(detail ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null;
};

// the daily lowest fare as a line, today's point marked
function Trend({ watch }: { watch: { day: string; low: number }[] }) {
  if (watch.length < 2) return null;
  const xs = watch.slice(-14);
  const lo = Math.min(...xs.map((w) => w.low));
  const hi = Math.max(...xs.map((w) => w.low));
  const y = (v: number) => (hi === lo ? 24 : 8 + ((hi - v) / (hi - lo)) * 32);
  const pts = xs.map((w, i) => `${6 + (i * 138) / (xs.length - 1)},${y(w.low).toFixed(1)}`);
  const last = pts.at(-1)!.split(",");
  return (
    <svg viewBox="0 0 152 48" className="h-12 w-[152px] shrink-0 text-foreground" role="img" aria-label={`Lowest fare each day: ${xs.map((w) => `${dateLabel(w.day)} ${Math.round(w.low)}`).join(", ")}`}>
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="5.5" className="fill-go stroke-soft" strokeWidth="2.5" />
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

  const small = (xs: TripOption[]) =>
    priced(xs).length > 0 && (
      <ul className="mt-2">
        {priced(xs).map((o) => (
          <li key={o.id} className="flex items-start justify-between gap-4 border-t border-soft-line py-3 text-[16px] leading-[1.35]">
            <span className="min-w-0">
              {o.url ? (
                <a href={o.url} target="_blank" rel="noreferrer" className="font-semibold underline-offset-4 hover:underline">
                  {o.title}
                </a>
              ) : (
                <span className="font-semibold">{o.title}</span>
              )}
              {o.detail && <span className="block text-[15px] text-muted">{o.detail}</span>}
            </span>
            {o.price != null && <span className="shrink-0 font-serif text-[19px] tabular">{money(o.price, o.currency)}</span>}
          </li>
        ))}
      </ul>
    );
  const box = `${softClass} p-5 md:p-6`;
  const radio = (on: boolean) => `flex items-start gap-3.5 rounded-[22px] bg-[var(--quiet)] p-4 text-[16px] leading-[1.45] ${on ? "shadow-[inset_0_0_0_2px_var(--foreground)]" : ""}`;

  return (
    <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="flight-h" className="min-w-0 space-y-4" id="flights">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div>
            <h2 id="flight-h" className="font-serif text-[32px] leading-[1.06] lg:text-[40px]">
              Your flight
            </h2>
            {settings.home && !editing && (
              <p className="mt-1 text-[16.5px] text-muted">
                {settings.home} to {settings.dest ?? "your city"}
                {settings.arriveBy ? `, landing by ${dateLabel(settings.arriveBy)}` : ""}
              </p>
            )}
          </div>
          {settings.home && !editing && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Change
            </Button>
          )}
        </div>

        {editing && (
          <form
            className={box}
            onSubmit={(e) => {
              e.preventDefault();
              run("settings", { action: "settings", ...(s.home ? { home_airport: s.home } : {}), ...(s.dest ? { dest_airport: s.dest } : {}), arrive_by: s.arriveBy || null }, "Saved. Your agents are searching again").then((ok) => ok && setEditing(false));
            }}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Flying from" hint="Airport code, like LOS">
                <Input value={s.home} maxLength={3} onChange={(e) => setS({ ...s, home: e.target.value.toUpperCase() })} placeholder="LOS" />
              </Field>
              <Field label="Landing at" hint="Like YYZ">
                <Input value={s.dest} maxLength={3} onChange={(e) => setS({ ...s, dest: e.target.value.toUpperCase() })} placeholder="YYZ" />
              </Field>
              <Field label="Land by">
                <Input type="date" value={s.arriveBy} onChange={(e) => setS({ ...s, arriveBy: e.target.value })} />
              </Field>
            </div>
            <div className="mt-4 flex gap-2">
              <Button disabled={busy === "settings"}>{busy === "settings" ? "Saving…" : "Save, and search"}</Button>
              {settings.home && (
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        )}

        {low && (
          <div className={`${box} flex flex-wrap items-center gap-x-6 gap-y-3`}>
            <p className="min-w-0 flex-1 basis-52">
              <span className="block text-[15.5px] text-muted">The lowest fare {lowWhen}</span>
              <span className="mt-1 block font-serif text-[38px] leading-none tabular">{money(low.low, low.currency)}</span>
              <span className="mt-2 block text-[15.5px] leading-[1.35]">{earlier != null ? (low.low <= earlier ? "The lowest this week." : `It was ${money(earlier, low.currency)} earlier this week.`) : ""} Checked every morning.</span>
            </p>
            <Trend watch={watch} />
          </div>
        )}
        {!live && <p className="text-[15.5px] leading-[1.4] text-muted">Live fares are being switched on. Until then your agents fill in your trip on the big booking sites, so one tap shows today&apos;s prices.</p>}

        {fl.length > 0 ? (
          <ul className="space-y-3">
            {fl.map((o) => {
              const open = bookFor === o.id;
              const site = o.url ?? search[0]?.url ?? null;
              return (
                <li key={o.id} className={box}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <span className="min-w-0 flex-1 basis-52">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[18px] font-[650] leading-[1.25]">{o.title}</span>
                        {o.id === cheapest && fl.length > 1 && <Tag>Cheapest</Tag>}
                        {o.id === fastest && o.id !== cheapest && <Tag>Fastest</Tag>}
                      </span>
                      <span className="mt-0.5 block text-[15.5px] leading-[1.35] text-muted">{[(o.detail ?? "").replace(/ · /g, ", "), o.starts_at ? `leaves ${when(o.starts_at)}` : ""].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="flex items-center gap-4">
                      <span className="font-serif text-[28px] leading-none tabular">{money(o.price, o.currency)}</span>
                      {o.chosen_at ? (
                        <Tag tone="go">
                          <Check className="size-3.5" strokeWidth={3} aria-hidden /> Booked
                        </Tag>
                      ) : (
                        <Button variant={open ? "secondary" : "primary"} onClick={() => setBookFor(open ? null : o.id)} aria-expanded={open}>
                          {open ? "Close" : "Book"}
                        </Button>
                      )}
                    </span>
                  </div>

                  {open && (
                    <fieldset className="mt-5 space-y-3 border-t border-soft-line pt-5">
                      <legend className="sr-only">How do you want to book it?</legend>
                      <label className={`${radio(choice === "links")} cursor-pointer`}>
                        <input type="radio" name={`book-${o.id}`} checked={choice === "links"} onChange={() => choose("links")} className="mt-0.5 size-5 shrink-0 accent-current" />
                        <span>
                          <span className="block font-semibold">Book it yourself</span>
                          <span className="text-muted">On the airline&apos;s or booking site&apos;s own page. You pay them.</span>
                        </span>
                      </label>
                      <label className={`${radio(choice === "pay_link")} ${payable(o) ? "cursor-pointer" : "opacity-60"}`}>
                        <input type="radio" name={`book-${o.id}`} checked={choice === "pay_link"} disabled={!payable(o)} onChange={() => choose("pay_link")} className="mt-0.5 size-5 shrink-0 accent-current" />
                        <span>
                          <span className="block font-semibold">Get a payment link</span>
                          <span className="text-muted">{payable(o) ? "Your agents hold the fare at Jinko, a travel provider, and you pay on Jinko's page. Your name, date of birth and contact details go to Jinko for this booking." : "Only for fares your agents found live, and this isn't one."}</span>
                        </span>
                      </label>

                      {choice === "links" && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {site && (
                            <ButtonLink href={site} external size="lg">
                              {o.url ? "Open the booking page" : "Search with your trip filled in"} <ExternalLink className="size-4" aria-hidden />
                            </ButtonLink>
                          )}
                          <Button variant="secondary" size="lg" disabled={busy === o.id} onClick={() => run(o.id, { action: "booked", optionId: o.id }, "Ticked off your plan")}>
                            <Check className="size-[18px]" aria-hidden /> I booked it
                          </Button>
                        </div>
                      )}

                      {choice === "pay_link" && payable(o) && (
                        <form
                          className="space-y-4 pt-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const { consent, ...rest } = t;
                            run("book", { action: "book", optionIds: [o.id], consent: consent || undefined, travellers: Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) }, "Holding your fare. The payment link arrives in a minute or two").then((ok) => ok && setBookFor(null));
                          }}
                        >
                          <div className="grid gap-4 sm:grid-cols-2">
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
                            <Field label="Passport number" hint="Only if the airline asks. It goes to Jinko for this booking, and Ivyward never keeps it.">
                              <Input value={t.passport} onChange={(e) => setT({ ...t, passport: e.target.value })} autoComplete="off" />
                            </Field>
                          </div>
                          <label className="flex cursor-pointer items-start gap-3.5 rounded-[22px] bg-[var(--quiet)] p-4 text-[16px] leading-[1.45]">
                            <input type="checkbox" checked={t.consent} onChange={(e) => setT({ ...t, consent: e.target.checked })} className="mt-0.5 size-6 shrink-0 accent-current" />
                            <span>Send these details to Jinko (through Monid, Ivyward&apos;s travel data service) to hold this fare. I&apos;ll pay Jinko on its own page.</span>
                          </label>
                          <Button size="lg" disabled={busy === "book" || !t.consent}>
                            {busy === "book" ? "Holding it…" : "Send me the payment link"}
                          </Button>
                        </form>
                      )}
                      <p className="text-[15px] leading-[1.4] text-muted">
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
          <p className="text-[16px] leading-[1.45] text-muted">{settings.home ? "Your agents are searching. Fares appear here, and you hear when one drops." : "Say where you're flying from, and your agents start searching."}</p>
        )}
        {search.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[16px] text-muted">{fl.length ? "Or search yourself" : "Search with your trip filled in"}</span>
            {search.map((o) => (
              <a key={o.id} href={o.url ?? "#"} target="_blank" rel="noreferrer" className={chipClass(false)}>
                {o.title.replace(/^Search on /, "")} <ExternalLink className="size-4" aria-hidden />
              </a>
            ))}
          </div>
        )}

        {booking && (
          <Panel tone={booking.status === "awaiting_payment" ? "signal" : booking.status === "failed" ? "stop" : "go"} className="p-5 text-[16.5px] leading-[1.45]">
            {booking.status === "building" && <p>Your agents are holding the fare at Jinko. The payment link arrives here and by email in a minute or two.</p>}
            {booking.status === "awaiting_payment" && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <p className="min-w-0 flex-1 basis-52">Your fare is held{booking.price ? ` at ${money(booking.price, booking.currency)}` : ""}. Pay on Jinko&apos;s page to book it.</p>
                {booking.pay_url && (
                  <ButtonLink href={booking.pay_url} external size="lg">
                    Pay on Jinko <ExternalLink className="size-4" aria-hidden />
                  </ButtonLink>
                )}
              </div>
            )}
            {(booking.status === "paid" || booking.status === "booked") && <p className="font-semibold">Booked. {booking.note}</p>}
            {booking.status === "failed" && <p>We couldn&apos;t make a payment link: {booking.note} You can still book it yourself.</p>}
          </Panel>
        )}
      </section>

      <div className="min-w-0 space-y-4">
        <section aria-labelledby="stay-h" className={box} id="housing">
          <div className="flex items-center justify-between gap-3">
            <h3 id="stay-h" className={h2Class}>
              Where you&apos;ll live
            </h3>
            <ThingPic thing="home" size={56} />
          </div>
          {housing.deadline && (
            <p className="mt-1 text-[16px] leading-[1.45]">
              The school&apos;s housing closes on <span className="font-semibold">{dateLabel(housing.deadline)}</span>.
            </p>
          )}
          {small(stays) || <p className="mt-1 text-[16px] leading-[1.45] text-muted">Your agents are looking for your first nights near campus.</p>}
          {housing.url && (
            <ButtonLink href={housing.url} external variant="secondary" className="mt-4">
              The housing page <ExternalLink className="size-4" aria-hidden />
            </ButtonLink>
          )}
        </section>
        {pickup.kind && (
          <section aria-labelledby="pickup-h" className={box}>
            <div className="flex items-center justify-between gap-3">
              <h3 id="pickup-h" className={h2Class}>
                From the airport
              </h3>
              <ThingPic thing="suitcase" size={56} />
            </div>
            <p className="mt-1 text-[16px] leading-[1.45]">
              {pickup.kind === "offered" ? "Your school meets new students at the airport. " : "Your school doesn't meet students there. Your city guide says how to get to campus. "}
              <span className="text-muted">{pickup.note}</span>
            </p>
            {pickup.url && (
              <ButtonLink href={pickup.url} external variant="secondary" className="mt-4">
                {pickup.kind === "offered" ? "Sign up" : "Details"} <ExternalLink className="size-4" aria-hidden />
              </ButtonLink>
            )}
          </section>
        )}
        <section aria-labelledby="car-h" className={box}>
          <h3 id="car-h" className={h2Class}>
            A car
          </h3>
          <p className="mt-1 text-[16px] leading-[1.45] text-muted">{carCountry ? "Outside the big cities a car can help. " : "Most students there manage without one. "}Drivers under 25 often pay extra.</p>
          {small(cars)}
          <Button variant="secondary" className="mt-4" disabled={busy === "car"} onClick={() => run("car", { action: "search", kinds: ["car"] }, "Searching for rental cars")}>
            <RefreshCw className="size-4" aria-hidden /> Compare rentals
          </Button>
        </section>
      </div>
    </div>
  );
}
